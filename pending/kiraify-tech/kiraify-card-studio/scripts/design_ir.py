"""Scene tree shared by the grammar solver, the v1 compiler and review tools."""
from card_studio import validate


def node(key, role, anchor, layer):
    """Keep layout/paint separate so only App-supported properties reach v1."""
    return {'id': key, 'semanticRole': role, 'anchor': anchor, 'editable': True,
            'collisionPolicy': 'allow_occlusion' if role == 'decorative_text' else
                               'protect' if role in ('information', 'subject', 'qr') else 'underlay',
            'box': [layer[k] for k in ('x', 'y', 'w', 'h')],
            'paint': {k: v for k, v in layer.items() if k not in ('id', 'x', 'y', 'w', 'h', 'zIndex')}}


def group(key, priority, children):
    return {'id': key, 'priority': priority, 'children': children}


def compile_scene(scene):
    layers = []
    for branch in sorted(scene['groups'], key=lambda g: g['priority']):
        for child in branch['children']:
            layers.append({'id': child['id'], **dict(zip(('x', 'y', 'w', 'h'), child['box'])),
                           **child['paint'], 'zIndex': len(layers)})
    return {'canvasWidth': scene['canvas'][0], 'canvasHeight': scene['canvas'][1],
            'backgroundColor': scene['backgroundColor'], 'elements': layers}


def compile_design(ir):
    design = {'version': 'json_card_v1', 'renderer': 'json_card_scene', 'templateId': ir['templateId'],
              'variables': {'aiCustom': True, 'showQr': ir['showQr']},
              **{side: compile_scene(ir['faces'][side]) for side in ('front', 'back')}}
    report = validate(design)
    if not report['ok']:
        raise ValueError(', '.join(report['errors']))
    return design


def decorative_ids(scene):
    return [n['id'] for g in scene['groups'] for n in g['children']
            if n['semanticRole'] == 'decorative_text' and n['collisionPolicy'] == 'allow_occlusion']


def scene_rules(scene, constraints):
    return {'decorativeText': decorative_ids(scene), 'protectFaces': True, 'reviewSubjects': True,
            'bodyTextMinContrast': constraints['bodyTextMinContrast'],
            'bottomSubjects': [n['id'] for g in scene['groups'] for n in g['children']
                               if n['semanticRole'] == 'subject' and n['anchor'] == 'canvas.bottom'],
            'alignments': scene.get('alignments', [])}


def review_rules(design, ir, rules=None):
    if ir.get('version') != 1 or ir.get('templateId') != design.get('templateId'):
        raise ValueError('Design IR must belong to this card')
    merged = dict(rules or {})
    for side in ('front', 'back'):
        layers = {e['id']: e for e in design[side]['elements']}
        derived = scene_rules(ir['faces'][side], ir['grammar']['constraints'])
        derived['decorativeText'] = [eid for eid in derived['decorativeText']
                                     if eid in layers and layers[eid]['type'] == 'text' and not layers[eid].get('binding')]
        derived['bottomSubjects'] = [eid for eid in derived['bottomSubjects']
                                     if eid in layers and layers[eid]['type'] == 'image']
        derived['alignments'] = [op for op in derived['alignments']
                                 if all(eid in layers and layers[eid]['type'] == 'text' for eid in op['ids'])]
        merged[side] = {**derived, **merged.get(side, {})}
    return merged
