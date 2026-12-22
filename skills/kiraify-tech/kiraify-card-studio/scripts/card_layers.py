"""Build a local web-editor draft. Only explicitly selected artwork moves."""
from __future__ import annotations

import json
import re
from base64 import b64decode, b64encode
from copy import deepcopy
from io import BytesIO
from math import ceil, floor
from pathlib import Path
from tempfile import TemporaryDirectory
from uuid import uuid4
from zipfile import ZIP_DEFLATED, ZipFile

import card_studio as studio
from card_layout import bounds, visible
from card_qr import mobile_scan_failures
from PIL import Image, ImageChops, ImageDraw, ImageOps

SIDES = ('front', 'back')
WIDTH = 1360
SHIFT = .045
LIMIT = 64_000_000  # card-editor-web/motion-document.js, uncompressed bytes
BASE_ID = 'base:card'


def png_url(image):
    buffer = BytesIO()
    image.save(buffer, format='PNG')
    return 'data:image/png;base64,' + b64encode(buffer.getvalue()).decode('ascii')


def read_png(url):
    if not url.startswith('data:image/png;base64,'):
        raise ValueError('Expected embedded PNG')
    with Image.open(BytesIO(b64decode(url.split(',', 1)[1], validate=True))) as image:
        return image.convert('RGBA')


def project_image(value, root, profile):
    path = studio.asset_path(value, root, profile).resolve()
    if not path.is_relative_to(root):
        raise ValueError('Copy artwork inside the project before embedding it')
    with Image.open(path) as source:
        if getattr(source, 'is_animated', False):
            raise ValueError('Use still artwork for this export')
    return path


def local_image(value, root, profile):
    with Image.open(project_image(value, root, profile)) as source:
        image = ImageOps.exif_transpose(source).convert('RGBA')
        image.info.clear()
        return png_url(image)


def movement_plan(scene, depths, side):
    if not isinstance(depths, dict) or len(depths) > 7:
        raise ValueError(f'{side}: choose at most 7 moving elements plus the base card')
    elements = {e['id']: e for e in scene['elements']}
    for eid, depth in depths.items():
        if eid == BASE_ID or not re.fullmatch(r'[A-Za-z0-9_.:-]{1,64}', eid) or eid not in elements:
            raise ValueError(f'{side}: unknown or invalid layer ID {eid}')
        if elements[eid]['type'] in ('text', 'qr', 'craft'):
            raise ValueError(f'{side}.{eid}: keep text, QR and finishes on the base')
        if not studio.number(depth) or not 0 < depth <= 1:
            raise ValueError(f'{side}.{eid}: depth must be in (0, 1]')
    # Depth determines occlusion in V2. Keep V1 paint order at equal depths.
    return sorted((e for e in scene['elements'] if e['id'] in depths),
                  key=lambda e: (depths[e['id']], e.get('zIndex', 0)))


def moving_layer(e, depth, scene, profile, root):
    if e['type'] == 'image':
        project_image(studio.resolve(e, profile), root, profile)
    scale = WIDTH / scene['canvasWidth']
    height = round(scene['canvasHeight'] * scale)
    image = studio.element_layer(e, profile, root, scale, [])
    x, y = studio.layer_origin(e, image, scale)
    frame = dict(x=x/WIDTH, y=y/height, width=image.width/WIDTH, height=image.height/height)
    eid = e['id']
    if not (-2 <= frame['x'] <= 2 and -2 <= frame['y'] <= 2 and
            .01 <= frame['width'] <= 3 and .01 <= frame['height'] <= 3):
        raise ValueError(f'{eid}: frame exceeds V2 limits')
    alpha = image.getchannel('A')
    ink = alpha.getbbox()
    if not ink or ink[0]+x >= WIDTH or ink[1]+y >= height or ink[2]+x <= 0 or ink[3]+y <= 0:
        raise ValueError(f'{eid}: empty or off-canvas moving layer')
    # Protect the whole text frame and QR quiet zone even between sampled tilts.
    travel = ceil(min(WIDTH, height) * SHIFT * depth)
    for fixed in scene['elements']:
        if fixed['type'] not in ('text', 'qr') or not visible(fixed, profile):
            continue
        l, t, r, b = (p * scale for p in bounds(fixed))
        region = (max(0, floor(l)-x-travel), max(0, floor(t)-y-travel),
                  min(image.width, ceil(r)-x+travel), min(image.height, ceil(b)-y+travel))
        if region[0] < region[2] and region[1] < region[3] and alpha.crop(region).getbbox():
            raise ValueError(f"{eid}: motion may cover {fixed['id']}, move it or reduce depth")
    return dict(id=eid, depth=depth, frame=frame, imageUrl=png_url(image))


def build_document(design, profile, plan, root):
    if not isinstance(plan, dict) or set(plan) - set(SIDES):
        raise ValueError('Use front/back in the motion plan')
    base = deepcopy(design)
    variables = base.setdefault('variables', {})
    document = dict(schema='card_document_v2', id=str(uuid4()), profile={}, blocks=[], faces=[],
                    theme={'id': 'custom'}, metadata=dict(localMotionDraft=True, legacyCardDesign=base))
    for side in SIDES:
        scene = base[side]
        pixels = round(WIDTH * scene['canvasHeight'] / scene['canvasWidth'])
        if pixels < 1 or pixels * WIDTH > 24_000_000:
            raise ValueError('Preview height is outside portable rendering limits')
        depths = plan.get(side, {})
        moving = movement_plan(scene, depths, side)
        background = {'color': scene.get('backgroundColor', 0xffffffff)}
        kind = 'solid'
        if scene.get('backgroundImageUrl'):
            if len(scene.get('backgroundGradientColors', [])) >= 2:
                raise ValueError(f'{side}: put the image above the gradient as a separate element')
            kind = 'image'
            background['imageUrl'] = scene['backgroundImageUrl'] = local_image(scene['backgroundImageUrl'], root, profile)
        elif len(scene.get('backgroundGradientColors', [])) >= 2:
            kind = 'gradient'
            background['colors'] = scene['backgroundGradientColors']
        canvas = dict(width=scene['canvasWidth'], height=scene['canvasHeight'],
                      background=dict(type=kind, value=background))
        if 'printSpec' in scene:
            canvas['printSpec'] = scene['printSpec']
        face = dict(id=side, side=side, canvas=canvas, layers=[])
        document['faces'].append(face)
        if moving:
            layers = [dict(id=BASE_ID, source='card', depth=0)]
            layers.extend(moving_layer(e, depths[e['id']], scene, profile, root) for e in moving)
            face['motion'] = dict(parallaxLayers=layers, maxShiftFraction=SHIFT)
        scene['elements'] = [e for e in scene['elements'] if e['id'] not in depths]
        for e in scene['elements']:
            binding = e.get('binding')
            if binding:
                # Keep per-element fallbacks independent of the shared value.
                variables[binding] = studio.resolve({'binding': binding}, profile)
            if e['type'] == 'image':
                if binding and variables[binding]:
                    variables[binding] = local_image(variables[binding], root, profile)
                    e.pop('fallback', None)
                elif e.get('fallback'):
                    e['fallback'] = local_image(e['fallback'], root, profile)
                elif not e.get('hideWhenEmpty'):
                    raise ValueError(f"{e['id']}: missing artwork")
                # Web previews use the baked image. The source effect stays in design.json.
                e.get('style', {}).pop('portraitEffect', None)
            block_id = f"element_{side}_{e['id']}"
            document['blocks'].append(dict(id=block_id, kind='canvas_element', variant=e['type'], data=e))
            layout = dict(x=e['x'], y=e['y'], width=e['w'], height=e['h'],
                          rotation=e.get('rotation', 0), opacity=e.get('opacity', 1), zIndex=e.get('zIndex', 0))
            face['layers'].append(dict(blockId=block_id, layout=layout))
    if variables.get('name'):
        document['profile']['name'] = variables['name']
    return document


def read_base(document, face, temp):
    """Resolve the exported blocks and variables without reading the source assets."""
    legacy = document['metadata']['legacyCardDesign']
    scene = deepcopy(legacy[face['side']])
    blocks = {b['id']: b['data'] for b in document['blocks']}
    canvas = face['canvas']
    scene['canvasWidth'], scene['canvasHeight'] = canvas['width'], canvas['height']
    background = canvas['background']['value']
    scene['backgroundColor'] = background['color']
    scene['backgroundGradientColors'] = background.get('colors', [])
    scene['elements'] = []
    for layer in face['layers']:
        element = deepcopy(blocks[layer['blockId']])
        placement = layer['layout']
        element.update(x=placement['x'], y=placement['y'], w=placement['width'], h=placement['height'],
                       zIndex=placement['zIndex'], rotation=placement['rotation'], opacity=placement['opacity'])
        scene['elements'].append(element)
    if scene.get('backgroundImageUrl'):
        read_png(background['imageUrl']).save(temp/'background.png')
        scene['backgroundImageUrl'] = 'background.png'
    for index, e in enumerate(scene['elements']):
        binding = e.pop('binding', None)
        if binding:
            value = legacy['variables'][binding]
            if value is not None and str(value).strip():
                e['fallback'] = value
        if e['type'] == 'image' and e.get('fallback'):
            path = temp/f'{index}.png'
            read_png(e['fallback']).save(path)
            e['fallback'] = path.name
    return studio.render_scene(scene, {}, temp, WIDTH, [])


def recompose(base, layers, shift=0):
    w, h = base.size
    out = base.copy()
    for layer, image in layers:
        box = layer['frame']
        if (round(box['width']*w), round(box['height']*h)) != image.size:
            raise ValueError('Unexpected motion image size')
        dx = shift * min(w, h) * layer['depth']
        out.alpha_composite(image, (round(box['x']*w + dx), round(box['y']*h)))
    return studio.clip(out, studio.mask_for(out.size, max(out.size) * 3.18 / 85.60))


def proof_sheet(rows, folder):
    """Keep the 150 px test at actual size. Show individual stages on a neutral ground."""
    from card_text import load_font
    font = load_font('noto-sans-sc.ttf', {'fontSize': 14, 'fontWeight': 600}, 1)
    w, h = rows[0][-1].size
    height = max(1, round(h * 340 / w))
    sheet = Image.new('RGBA', (1260, 2 * (height + 70) + 16), '#e9e9e6')
    draw = ImageDraw.Draw(sheet)
    for row, images in enumerate(rows):
        y = 16 + row * (height + 70)
        for col, (title, image) in enumerate(zip(('底稿', '独立前景', '零倾角合成', '150 px'), images)):
            x = 20 + col * 360
            size = 150 if col == 3 else 340
            draw.text((x, y), ('正面' if row == 0 else '背面') + '   /   ' + title, font=font, fill='#394552')
            if image is None:
                draw.text((x, y + height//2 + 20), '此面保持静态', font=font, fill='#606a70')
                continue
            tile = image.resize((size, max(1, round(h * size / w))), Image.Resampling.LANCZOS)
            if col == 1:
                for j in range(0, height, 10):
                    for i in range(0, size, 10):
                        color = '#939da9' if (i+j) % 20 else '#9ea8b3'
                        draw.rectangle((x+i, y+32+j, x+i+9, y+31+min(height, j+10)), fill=color)
            sheet.alpha_composite(tile, (x, y + 32 + (height - tile.height)//2))
    sheet.convert('RGB').save(folder/'proof.png')


def proof(document, original, profile, root, folder, temp):
    report = {}
    rows = []
    for face in document['faces']:
        side = face['side']
        base = read_base(document, face, temp)
        motion = face.get('motion', {})
        stack = sorted(motion.get('parallaxLayers', []), key=lambda layer: layer['depth'])
        if stack and stack[0] != dict(id=BASE_ID, source='card', depth=0):
            raise ValueError(f'{side}: expected a fixed base underneath the artwork')
        layers = [(layer, read_png(layer['imageUrl'])) for layer in stack[1:]]
        actual = recompose(base, layers)
        expected = studio.render_scene(original[side], profile, root, WIDTH, [])
        # Compare RGB too, including when the alpha channels match.
        diff = ImageChops.difference(actual, expected)
        painted = actual.getchannel('A').point(lambda a: 255 if a else 0)
        if diff.getchannel('A').getbbox() or any(ImageChops.multiply(c, painted).getbbox() for c in diff.split()[:3]):
            raise ValueError(f'{side}: zero-tilt pixels differ, check depth, border or occlusion order')
        actual.save(folder/f'{side}.png')
        def thumbnail(frame, width=340):
            return frame.resize((width, max(1, round(frame.height * width / WIDTH))), Image.Resampling.LANCZOS)
        mobile = [thumbnail(actual)]
        mobile[0].save(folder/f'{side}-340.png')
        thumbnail(actual, 150).save(folder/f'{side}-150.png')
        if layers:
            base.save(folder/f'{side}-base.png')
            for index, (_, image) in enumerate(layers, 1):
                image.save(folder/f'{side}-layer-{index}.png')
            for sign, label in ((-1, 'left'), (1, 'right')):
                tilted = recompose(base, layers, sign * motion['maxShiftFraction'])
                tilted.save(folder/f'{side}-{label}.png')
                mobile.append(thumbnail(tilted))
        codes = [(e['id'], str(studio.resolve(e, profile)), bounds(e)) for e in original[side]['elements']
                 if e['type'] == 'qr' and visible(e, profile)]
        failed = mobile_scan_failures(mobile, codes, 340 / original[side]['canvasWidth']) if codes else None
        if failed:
            raise ValueError(f'{side}: could not decode QR at 340 px: {sorted(failed)}')
        foreground = recompose(Image.new('RGBA', base.size), layers) if layers else None
        rows.append((base, foreground, actual, actual))
        report[side] = dict(zeroTiltPixelMatch=True, editableElements=len(face['layers']),
                            qrScan='not_applicable' if not codes else 'unavailable' if failed is None else 'passed',
                            movingIds=[layer['id'] for layer, _ in layers])
    proof_sheet(rows, folder)
    return report


def export_layers(path, out, profile, plan):
    root, folder = Path(path).resolve().parent, Path(out).resolve()
    design = studio.read_json(path)
    check = studio.validate(design)
    if not check['ok'] or design.get('version') != 'json_card_v1':
        raise ValueError(f"Expected one valid V1 design: {check['errors']}")
    folder.mkdir(parents=True, exist_ok=True)
    if any(folder.iterdir()):
        raise ValueError('Use a new or empty output directory')
    with TemporaryDirectory(dir=folder.parent) as staging:
        temp = Path(staging)
        package = temp/'card.kiraify'
        document = build_document(design, profile, plan, root)
        payload = json.dumps(document, ensure_ascii=False, allow_nan=False, separators=(',', ':')).encode()
        if len(payload) > LIMIT:
            raise ValueError('Reduce artwork size: card.json exceeds 64 MB')
        with ZipFile(package, 'w', ZIP_DEFLATED) as archive:
            archive.writestr('card.json', payload)
        with ZipFile(package) as archive:
            reopened = json.loads(archive.read('card.json'))
        proofs = temp/'proofs'
        proofs.mkdir()
        faces = proof(reopened, design, profile, root, proofs, temp)
        report = dict(ok=True, renderer='pillow-portable', appPixelParity=False, visualReview='not_run',
                      package=package.name, warnings=check['warnings'], faces=faces)
        studio.write_json(proofs/'layer-report.json', report)
        for file in proofs.iterdir():
            file.replace(folder/file.name)
        package.replace(folder/package.name)
        return report
