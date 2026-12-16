import json
from math import sin, pi
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "output/v7/strata75"
OUT.mkdir(parents=True,exist_ok=True)
MATERIALS = ROOT / "templates/materials"
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine="CYCLES"
scene.cycles.samples=10
scene.cycles.use_denoising=True
scene.cycles.max_bounces=3
scene.render.resolution_percentage=100
scene.render.image_settings.file_format="PNG"
scene.render.image_settings.color_mode="RGB"
scene.render.fps=60
scene.view_settings.view_transform="AgX"
scene.world=bpy.data.worlds.new("Graphite gallery")
scene.world.color=(.048,.053,.058)


def aim(obj,target):
    obj.rotation_euler=(Vector(target)-obj.location).to_track_quat("-Z","Y").to_euler()


def light(name,pos,power,size,wide):
    data=bpy.data.lights.new(name,"AREA")
    data.shape="RECTANGLE"
    data.energy=power
    data.size=size
    data.size_y=wide
    obj=bpy.data.objects.new(name,data)
    scene.collection.objects.link(obj)
    obj.location=pos
    aim(obj,(0,0,0))
    return obj


def mineral(name,color):
    mat=bpy.data.materials.new(name)
    mat.diffuse_color=(*color,1)
    mat.use_nodes=True
    nodes=mat.node_tree.nodes
    link=mat.node_tree.links.new
    shader=nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value=.31
    shader.inputs["Metallic"].default_value=.16
    shader.inputs["Coat Weight"].default_value=.28
    coords=nodes.new("ShaderNodeTexCoord")
    coords.location=(-1040,120)
    mapping=nodes.new("ShaderNodeMapping")
    mapping.location=(-840,120)
    mapping.inputs["Scale"].default_value=(1.35,3.1,3.8)
    link(coords.outputs["Generated"],mapping.inputs["Vector"])
    noise=nodes.new("ShaderNodeTexNoise")
    noise.location=(-620,120)
    noise.inputs["Scale"].default_value=4.1
    noise.inputs["Detail"].default_value=5.
    noise.inputs["Roughness"].default_value=.62
    noise.inputs["Distortion"].default_value=.52
    link(mapping.outputs["Vector"],noise.inputs["Vector"])
    ramp=nodes.new("ShaderNodeValToRGB")
    ramp.location=(-380,280)
    ramp.color_ramp.elements.remove(ramp.color_ramp.elements[1])
    for i,(t,gain) in enumerate([(.13,.25),(.38,.52),(.477,.79),(.5,.55),(.61,1.04),(.77,.54)]):
        point=ramp.color_ramp.elements.new(t) if i else ramp.color_ramp.elements[0]
        point.position=t
        point.color=(*(x*gain for x in color),1)
    link(noise.outputs["Fac"],ramp.inputs["Fac"])
    link(ramp.outputs["Color"],shader.inputs["Base Color"])
    bump=nodes.new("ShaderNodeBump")
    bump.location=(-240,-130)
    bump.inputs["Strength"].default_value=.24
    bump.inputs["Distance"].default_value=.012
    link(noise.outputs["Fac"],bump.inputs["Height"])
    link(bump.outputs["Normal"],shader.inputs["Normal"])
    return mat


def sheet(name,mat,height,fold,depth=2.6):
    vertices,faces=[],[]
    steps=144
    for i in range(steps+1):
        t=i/steps
        wave=fold*(.105*sin(2*pi*t-.6)+.052*sin(4*pi*t+.4)+.028*sin(7*pi*t))
        for y,z in [(-1,-1),(1,-1),(1,1),(-1,1)]:
            vertices.append((6*(t-.5),y*depth*.5,z*height*.5+wave))
        if i:
            for j in range(4):
                a=4*(i-1)+j
                b=4*(i-1)+(j+1)%4
                faces.append((a,b,b+4,a+4))
    faces.extend([(3,2,1,0),tuple(4*steps+j for j in range(4))])
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(vertices,[],faces)
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    obj.data.materials.append(mat)
    mod=obj.modifiers.new("Polished rim","BEVEL")
    mod.limit_method="ANGLE"
    mod.angle_limit=.3
    mod.width=height*.144
    mod.segments=8
    mod.use_clamp_overlap=False
    mod.harden_normals=True
    obj.modifiers.new("Face normals","WEIGHTED_NORMAL")
    return obj


def render(path,w,h):
    scene.render.resolution_x=w
    scene.render.resolution_y=h
    scene.render.filepath=str(path)
    bpy.ops.render.render(write_still=True)


camera=bpy.data.objects.new("Section",bpy.data.cameras.new("Orthographic"))
scene.collection.objects.link(camera)
camera.data.type="ORTHO"
camera.data.ortho_scale=5.68
camera.location=(0,-12,0)
aim(camera,(0,0,0))
scene.camera=camera
key=light("Softbox",(-2,-4,5),360,6,1.5)
light("Rim",(3,-3,1.3),65,2,.4)
bounce=light("Bounce",(-1,-2,-2),14,4,.6)
source=sheet("Lamina · orthographic relief",mineral("Calcite",(.52,.52,.52)),.716,0)
render(MATERIALS/"Lamina.png",1280,160)
source.hide_render=True
source.hide_set(True)
bounce.hide_render=True
palette=[
    mineral("Smoke",(.121,.094,.132)),mineral("Chalcedony",(.26,.212,.166)),
    mineral("Malachite",(.067,.37,.236)),mineral("Amethyst",(.285,.132,.358)),
    mineral("Amber",(.55,.28,.07)),mineral("Aquamarine",(.094,.29,.35))
]
for i in range(-14,15):
    color=[0,1,0,3,0,2,0,1,4,1,5,0,0][(i+14)%13]
    active=-1<=i<=1
    if active:
        color=2 if i==0 else 5
    slab=sheet("Stratum %02d"%(i+15),palette[color],.127,1)
    for frame,amount in [(1,0.),(6,.075),(15,.56),(24,.93),(31,1.)]:
        slab.location=(.031*sin(.62*i)+(1.23*amount if active else 0.),0.,
                       .131*i+(.30*amount*(1 if i>1 else -1) if not active else 0.))
        slab.keyframe_insert(data_path="location",frame=frame)
    if i==0:middle=slab
scene.frame_start=1
scene.frame_end=31
travel=[]
for frame in range(1,32):
    scene.frame_set(frame)
    travel.append(round(middle.location.x/1.23,6))
assert all(a<=b for a,b in zip(travel,travel[1:])),travel
(MATERIALS/"Lamina-motion.json").write_text(json.dumps(travel),encoding="utf8")
camera.location=(8,-14,5.5)
camera.data.ortho_scale=8.6
aim(camera,(.48,0,0))
light("Left wall",(-4,0,4.2),135,3,1.6)
light("Side edge",(6,1,2.3),175,3,.85)
scene.world.color=(.005,.007,.009)
if scene.world.node_tree:
    background=scene.world.node_tree.nodes.get("Background")
    if background:
        background.inputs["Color"].default_value=(.008,.010,.013,1.)
scene.render.resolution_x=1152
scene.render.resolution_y=810
scene.render.filepath="//strata.png"
scene.cycles.samples=16
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/"Lamina.blend"))
render(OUT/"strata.png",1152,810)
print("LAMINA_BAKED",len(travel))
