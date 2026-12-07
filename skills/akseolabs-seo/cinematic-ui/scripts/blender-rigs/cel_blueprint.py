"""Discrete Eevee lighting bands with Freestyle edge strokes on a blueprint field."""

DEFAULTS = {'engine': 'EEVEE', 'transparent': False, 'view_transform': 'Standard', 'look': 'None'}


def cel_material(studio):
    material = studio.surface('Blueprint | Cel foreground', (0.1, 0.36, 0.62), 1)
    tree = material.node_tree
    nodes, links = tree.nodes, tree.links
    diffuse = nodes.new('ShaderNodeBsdfDiffuse')
    light = nodes.new('ShaderNodeShaderToRGB')
    bands = nodes.new('ShaderNodeValToRGB')
    bands.color_ramp.interpolation = 'CONSTANT'
    deep, light_band = bands.color_ramp.elements
    deep.color = (0.035, 0.11, 0.23, 1)
    light_band.position = 0.62
    light_band.color = (0.42, 0.72, 0.9, 1)
    bands.color_ramp.elements.new(0.28).color = (0.13, 0.36, 0.62, 1)
    ink = nodes.new('ShaderNodeEmission')
    links.new(diffuse.outputs[0], light.inputs[0])
    links.new(light.outputs['Color'], bands.inputs['Fac'])
    links.new(bands.outputs['Color'], ink.inputs['Color'])
    links.new(ink.outputs[0], nodes.get('Material Output').inputs['Surface'])
    nodes.remove(nodes.get('Principled BSDF'))
    return material


def setup(studio):
    scene = studio.scene
    if scene.render.engine != 'BLENDER_EEVEE':
        raise ValueError('cel_blueprint requires EEVEE for the Shader to RGB lighting bands')
    studio.world((0.08, 0.14, 0.25), 0.12)
    studio.light('Graphic key', (-4, -5, 7), 3.0, size=2, sun=True)
    scene.render.use_freestyle = True
    lines = scene.view_layers[0].freestyle_settings.linesets
    lineset = lines[0] if lines else lines.new('Blueprint contours')
    lineset.linestyle.color = (0.024, 0.045, 0.085)
    lineset.linestyle.thickness = 1.25
    material = cel_material(studio)
    # Object-linked slots keep the style local to the subject, off the drafting ground.
    for obj in scene.objects:
        if obj.type != 'MESH':
            continue
        if not obj.material_slots:
            obj.data.materials.append(material)
        for slot in obj.material_slots:
            slot.link = 'OBJECT'
            slot.material = material
    studio.ground(studio.surface('Blueprint | Drafting ground', (0.032, 0.065, 0.115), 0.88))
