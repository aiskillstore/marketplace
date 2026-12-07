"""Render stills and frame sequences from shots.json. See references/art-department.md."""

import argparse
import json
import math
import runpy
import sys
from dataclasses import dataclass
from pathlib import Path

import bpy
from mathutils import Vector


RIG_DIR = Path(__file__).resolve().parent / 'blender-rigs'
RIGS = ('studio_cyclorama', 'obsidian_rim', 'editorial_daylight', 'cel_blueprint')


class RigStudio:
    """Small shared vocabulary for lighting and building a render set."""

    def __init__(self, scene):
        self.scene = scene
        self.transparent = scene.render.film_transparent
        self.collection = bpy.data.collections.new('Shoot studio')
        scene.collection.children.link(self.collection)

    def object(self, name, data):
        obj = bpy.data.objects.new(name, data)
        self.collection.objects.link(obj)
        return obj

    def world(self, color, strength):
        world = bpy.data.worlds.new('Shoot ambience')
        if world.node_tree is None:
            world.use_nodes = True
        background = world.node_tree.nodes.get('Background')
        background.inputs['Color'].default_value = (*color, 1)
        background.inputs['Strength'].default_value = strength
        self.scene.world = world

    def light(self, name, position, power, color=(1, 1, 1), *, size=4, target=(0, 0, 0.8), sun=False):
        light = bpy.data.lights.new(name, 'SUN' if sun else 'AREA')
        light.energy = power
        light.color = color
        if sun:
            light.angle = math.radians(size)
        elif isinstance(size, tuple):
            light.shape = 'RECTANGLE'
            light.size, light.size_y = size
        else:
            light.size = size
        obj = self.object(name, light)
        obj.location = position
        obj.rotation_euler = (Vector(target) - obj.location).to_track_quat('-Z', 'Y').to_euler()
        return obj

    def surface(self, name, color, roughness, *, metal=0, transmission=0, texture=0, anisotropy=0, bevel=0):
        material = bpy.data.materials.new(name)
        material.diffuse_color = (*color, 1)
        if material.node_tree is None:
            material.use_nodes = True
        tree = material.node_tree
        shader = tree.nodes.get('Principled BSDF')
        shader.inputs['Base Color'].default_value = (*color, 1)
        shader.inputs['Roughness'].default_value = roughness
        shader.inputs['Metallic'].default_value = metal
        shader.inputs['Transmission Weight'].default_value = transmission
        shader.inputs['Anisotropic'].default_value = anisotropy
        if texture:
            noise = tree.nodes.new('ShaderNodeTexNoise')
            noise.inputs['Scale'].default_value = 180
            bump = tree.nodes.new('ShaderNodeBump')
            bump.inputs['Strength'].default_value = texture
            bump.inputs['Distance'].default_value = 0.006
            tree.links.new(noise.outputs['Fac'], bump.inputs['Height'])
            tree.links.new(bump.outputs['Normal'], shader.inputs['Normal'])
        if bevel and self.scene.render.engine == 'CYCLES':
            rounded = tree.nodes.new('ShaderNodeBevel')
            rounded.inputs['Radius'].default_value = bevel
            if texture:
                tree.links.new(rounded.outputs['Normal'], bump.inputs['Normal'])
            else:
                tree.links.new(rounded.outputs['Normal'], shader.inputs['Normal'])
        return material

    def ground(self, material, *, sweep=False):
        # The sweep curves up behind a subject facing a camera on the negative Y side.
        profile = [(-80, -0.005), (80, -0.005)]
        if sweep and not self.transparent:
            profile = [(-80, -0.005), (5, -0.005)]
            for step in range(1, 17):
                angle = math.pi * step / 32
                profile.append((5 + 5 * math.sin(angle), -0.005 + 5 * (1 - math.cos(angle))))
            profile.append((10, 50))
        verts = [(x, y, z) for y, z in profile for x in (-80, 80)]
        faces = [(i, i + 1, i + 3, i + 2) for i in range(0, len(verts) - 2, 2)]
        mesh = bpy.data.meshes.new('Studio ground')
        mesh.from_pydata(verts, [], faces)
        mesh.update()
        mesh.materials.append(material)
        for face in mesh.polygons:
            face.use_smooth = sweep
        obj = self.object('Studio ground', mesh)
        if self.transparent:
            if self.scene.render.engine == 'CYCLES':
                obj.is_shadow_catcher = True
            else:
                obj.hide_render = True  # Eevee can't composite a Cycles shadow catcher into alpha.


@dataclass
class CameraPose:
    position: Vector
    target: Vector
    lens: float

    def write(self, camera):
        camera.location = self.position
        camera.rotation_euler = (self.target - self.position).to_track_quat('-Z', 'Y').to_euler()
        camera.data.lens = self.lens

    def manifest(self):
        return {'position': list(self.position), 'target': list(self.target), 'lens': round(self.lens, 3)}

    def toward(self, end, progress):
        if progress <= 0:
            return self
        if progress >= 1:
            return end
        t = progress * progress * (3 - 2 * progress)
        target = self.target.lerp(end.target, t)
        offset = orbit_offset(self.position - self.target, end.position - end.target, t)
        return CameraPose(target + offset, target, self.lens + (end.lens - self.lens) * t)


def orbit_offset(start, end, t):
    """Interpolate target-relative azimuth, elevation and radius for orbits and dollies."""
    a, b = math.atan2(start.y, start.x), math.atan2(end.y, end.x)
    if math.hypot(start.x, start.y) < 1e-6:
        a = b
    if math.hypot(end.x, end.y) < 1e-6:
        b = a
    azimuth = a + math.remainder(b - a, math.tau) * t
    low = math.atan2(start.z, math.hypot(start.x, start.y))
    high = math.atan2(end.z, math.hypot(end.x, end.y))
    elevation = low + (high - low) * t
    radius = start.length + (end.length - start.length) * t
    return radius * Vector((
        math.cos(elevation) * math.cos(azimuth),
        math.cos(elevation) * math.sin(azimuth),
        math.sin(elevation),
    ))


def camera_vector(spec, field):
    vector = Vector(spec[field])
    if len(vector) != 3 or not all(math.isfinite(v) for v in vector):
        raise ValueError(f'{field} must have three finite coordinates')
    return vector


def camera_pose(spec, sensor):
    position = camera_vector(spec, 'position')
    target = camera_vector(spec, 'target')
    if (target - position).length < 1e-6:
        raise ValueError('camera position and target must differ')
    if 'lens' in spec:
        lens = float(spec['lens'])
    else:
        fov = float(spec['fov'])
        if not 0 < fov < 180:
            raise ValueError('camera fov must be between 0 and 180 degrees')
        lens = (sensor / 2) / math.tan(math.radians(fov) / 2)
    if not math.isfinite(lens) or lens <= 0:
        raise ValueError('camera lens must be a positive focal length in mm')
    return CameraPose(position, target, lens)


def shot_cameras(shot, camera, start, end):
    animated = 'camera_from' in shot or 'camera_to' in shot
    if not animated:
        return camera_pose(shot['camera'], camera.data.sensor_width), None
    if not all(key in shot for key in ('camera_from', 'camera_to')) or 'frames' not in shot or end <= start:
        raise ValueError('camera animation requires camera_from, camera_to and frames: [start, end] with start < end')
    sensor = camera.data.sensor_width
    return camera_pose(shot['camera_from'], sensor), camera_pose(shot['camera_to'], sensor)


def configure_render(scene, spec, draft):
    engine = str(spec.get('engine', 'EEVEE')).upper()
    scene.render.engine = 'CYCLES' if engine == 'CYCLES' else 'BLENDER_EEVEE'
    samples = int(spec.get('samples', 64))
    if draft:
        samples = max(8, samples // 4)
    if engine == 'CYCLES':
        scene.cycles.samples = samples
        scene.cycles.use_denoising = True
    else:
        scene.eevee.taa_render_samples = samples
    scene.render.film_transparent = bool(spec.get('transparent', True))
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA' if scene.render.film_transparent else 'RGB'
    scene.render.image_settings.color_depth = '8'
    scene.render.resolution_percentage = 100
    if spec.get('view_transform'):
        scene.view_settings.view_transform = spec['view_transform']
    if spec.get('look'):
        scene.view_settings.look = spec['look']
    return samples


def create_camera(scene):
    data = bpy.data.cameras.new('shoot-cam')
    data.sensor_fit = 'HORIZONTAL'
    data.sensor_width = 36
    camera = bpy.data.objects.new('shoot-cam', data)
    scene.collection.objects.link(camera)
    scene.camera = camera
    return camera


def render_shot(scene, camera, shot, spec, args):
    name = shot['name']
    start, end = map(int, shot.get('frames') or [shot.get('frame', scene.frame_current)] * 2)
    if end < start:
        raise ValueError('frames must run from start to end in ascending order')
    first, last = shot_cameras(shot, camera, start, end)
    w, h = map(int, shot.get('size', spec.get('size', [1200, 1200])))
    if args.draft:
        w, h = max(64, w // 2), max(64, h // 2)
    scene.render.resolution_x, scene.render.resolution_y = w, h

    folder = args.out / name
    folder.mkdir(parents=True, exist_ok=True)
    files = []
    for index, frame in enumerate(range(start, end + 1), 1):
        scene.frame_set(frame)
        pose = first.toward(last, (frame - start) / (end - start)) if last else first
        pose.write(camera)
        filename = f'{index:04d}.png'
        scene.render.filepath = str(folder / filename)
        bpy.ops.render.render(write_still=True)
        files.append(f'{name}/{filename}')

    print(f'[shoot] {name}: {len(files)} frame(s) at {w}x{h}')
    record = {
        'frames': len(files), 'size': [w, h], 'source_frames': [start, end],
        'camera': first.manifest(), 'files': files,
    }
    if last:
        record.update(camera_from=first.manifest(), camera_to=last.manifest(), camera_ease='smoothstep')
    return record


def main(argv):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--shots', required=True, type=Path)
    parser.add_argument('--out', required=True, type=Path)
    parser.add_argument('--draft', action='store_true')
    parser.add_argument('--only', default='', help='Comma-separated list of shot names')
    args = parser.parse_args(argv)
    spec = json.loads(args.shots.read_text(encoding='utf-8'))

    rig_name = spec.get('rig')
    rig = None
    if rig_name is not None:
        if rig_name not in RIGS:
            raise ValueError(f'Unknown rig {rig_name!r}. Choose one of: {", ".join(RIGS)}')
        rig = runpy.run_path(str(RIG_DIR / f'{rig_name}.py'))
        spec = {**rig['DEFAULTS'], **spec}
    if spec.get('build'):
        builder = args.shots.resolve().parent / spec['build']
        # Keep the original builder globals, including string-valued ARGS paths.
        builder_args = argparse.Namespace(**{**vars(args), 'shots': str(args.shots), 'out': str(args.out)})
        runpy.run_path(str(builder), init_globals={'bpy': bpy, 'ARGS': builder_args}, run_name='__build__')

    args.out = args.out.resolve()
    scene = bpy.context.scene
    samples = configure_render(scene, spec, args.draft)
    if rig:
        rig['setup'](RigStudio(scene))
    camera = create_camera(scene)
    manifest = {
        'blender': bpy.app.version_string, 'engine': scene.render.engine, 'samples': samples,
        'view_transform': scene.view_settings.view_transform, 'transparent': scene.render.film_transparent,
        'draft': args.draft, 'shots': {},
    }
    if rig:
        manifest['rig'] = rig_name
    only = {name for name in args.only.split(',') if name}
    for shot in spec['shots']:
        name = shot['name']
        if not only or name in only:
            try:
                manifest['shots'][name] = render_shot(scene, camera, shot, spec, args)
            except (KeyError, TypeError, ValueError) as error:
                raise ValueError(f'Shot {name!r}: {error}') from error
    args.out.mkdir(parents=True, exist_ok=True)
    output = args.out / 'manifest.json'
    output.write_text(json.dumps(manifest, indent=2), encoding='utf-8')
    print(f'[shoot] manifest -> {output}')


if __name__ == '__main__':
    main(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
