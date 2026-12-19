#!/usr/bin/env python3
"""List offline templates and compile a profile into an editable Kiraify card."""
import argparse
import json
import math
import re
import sys
from pathlib import Path
from unicodedata import normalize

from card_fonts import source_metadata
from card_review import luminance, qr_contrast
from card_studio import ROOT, asset_path, read_json, resolve, rgba, validate, write_json
from card_subject import analyze, automatic_crop, nearest_palette, union
from card_text import TEXT_LAYOUT_SCALE, clusters, fallback_glyphs, metrics_for, missing_glyphs

CATALOG = ROOT / 'assets/templates/catalog.json'
CHARACTER_CATALOG = ROOT / 'assets/templates/character-palettes.json'
FONT_GUIDE = ROOT / 'assets/fonts/card-font-guide.json'
FACES = ('front', 'back')


def image_binding(image, profile):
    preferred = image.get('preferBinding')
    return preferred if preferred and resolve({'binding': preferred}, profile) else image['binding']


def template_contract(catalog, template_id):
    template = catalog['templates'][template_id]
    faces = {}
    for side in FACES:
        face = template[side]
        slots = []
        for slot in face['slots']:
            role = catalog['typography'][slot['role']]
            contract = {'elementId': f'{side}_{slot["id"]}', 'binding': slot['binding'],
                        'minFontSize': role['minSize'], 'maxLines': slot['lines'],
                        'empty': 'required' if slot['binding'] == 'name' else 'omit'}
            if slot.get('zone'):
                contract['zone'] = slot['zone']
            if slot.get('writingMode'):
                contract['writingMode'] = slot['writingMode']
            if 'withoutDescription' in slot:
                contract['minFontSizeWithoutDescription'] = catalog['typography'][slot['withoutDescription']]['minSize']
            slots.append(contract)
        faces[side] = {'textSlots': slots, 'imageSlot': {
            'elementId': f'{side}_image', 'binding': face['image']['binding'], 'empty': 'omit',
            'fit': face['image'].get('fit', 'cover or contain according to subject bounds'),
            'shape': face['image'].get('shape', 'rounded'),
            **({'preferBinding': face['image']['preferBinding']} if face['image'].get('preferBinding') else {})}}
    return {key: template[key] for key in ('label', 'use', 'orientation', 'canvas', 'palette', 'margin') } | {
        'id': template_id, 'faces': faces,
        **({'rhythm': template['rhythm']} if 'rhythm' in template else {}),
        **({'referenceCards': template['referenceCards']} if 'referenceCards' in template else {}),
    }


def element(eid, kind, box, style, **data):
    return {'id': eid, 'type': kind, **dict(zip(('x', 'y', 'w', 'h'), box)), 'style': style, **data}


def color(tokens, role):
    return 0xff000000 | int(tokens[role][1:], 16)


def measure_slot(slot, value, width, height, line_limit, tokens, role, shrink, reduction):
    style = {**role, 'color': color(tokens, role['color']), 'maxLines': line_limit}
    if slot.get('align'):
        style['align'] = slot['align']
    floor = style.pop('minSize')
    preferred = style['fontSize']
    available = round(width * TEXT_LAYOUT_SCALE)
    vertical = slot.get('writingMode') == 'vertical'
    if vertical:
        count = len(list(clusters(normalize('NFC', value).replace('\n', '').replace('\r', ''))))
        style['writingMode'] = 'vertical'
    for font_size in range(max(floor, preferred - reduction), (floor if shrink else preferred) - 1, -1):
        style['fontSize'] = font_size
        metrics = metrics_for(style, TEXT_LAYOUT_SCALE)
        if vertical:
            # Leave a little space for the native renderer's per-glyph line box.
            rows = max(1, math.floor((height - 3) / (font_size * style['height'])))
            required = math.ceil(count / rows)
            widest = required * (font_size + style.get('letterSpacing', 0)) * TEXT_LAYOUT_SCALE
            style['columnLength'] = rows
            fit = required <= line_limit and widest <= available
            if fit:
                break
            continue
        lines = metrics.wrap(value, available)
        widest = max(map(metrics.width, lines), default=0)
        required = len(lines)
        fit = required <= line_limit and widest <= available
        if fit:
            break
    if not vertical:
        used = lines[:line_limit]
        height = math.ceil(max(metrics.required_height(used) / TEXT_LAYOUT_SCALE,
                               len(used) * font_size * style['height']) + 3)
    return {'slot': slot, 'value': value, 'style': style, 'height': height, 'fits': fit,
            'preferredFontSize': preferred, 'requiredLines': required,
            'measuredWidth': round(widest / TEXT_LAYOUT_SCALE, 2)}


def rhythm_gaps(sizes, base):
    """Space blocks by type scale instead of one flat gap.

    A display line needs more air below it than a pair of small labels do, so the
    gap is derived from the larger of the two adjacent font sizes and stays
    inside a narrow band around the template's own gap.
    """
    if len(sizes) < 2:
        return []
    gaps = []
    for upper, lower in zip(sizes, sizes[1:]):
        gaps.append(max(2, min(round(base * max(upper, lower) / 16), base * 3)))
    return gaps


def place_text(slots, frame, line_mode, tokens, gap, stack=.16, rhythm=False):
    if not slots:
        return [], []
    x, y, width, height = frame
    shrink = line_mode == 'fit'
    max_reduction = max(role['fontSize'] - role['minSize'] for _, _, role in slots) if shrink else 0
    for reduction in range(max_reduction + 1):
        runs = [measure_slot(slot, value, width, height, 1 if line_mode == 'compact' else slot['lines'],
                             tokens, role, shrink, reduction) for slot, value, role in slots]
        content = sum(run['height'] for run in runs)
        gaps = rhythm_gaps([run['style']['fontSize'] for run in runs], gap) if rhythm \
            else [gap] * max(0, len(runs) - 1)
        room = height - content
        if gaps and sum(gaps) > room:
            # Compress the rhythm instead of dropping a block when the stack is tight.
            scale = max(0.0, room) / sum(gaps)
            gaps = [g * scale for g in gaps]
        total = content + sum(gaps)
        if total <= height and (shrink or all(run['fits'] for run in runs)):
            break
    else:
        return None
    y += round((height - total) * stack)
    elements, decisions = [], []
    for index, run in enumerate(runs):
        slot, style = run['slot'], run['style']
        elements.append(element(slot['id'], 'text', (x, y, width, run['height']), style,
                                binding=slot['binding'], hideWhenEmpty=True))
        decisions.append({'elementId': slot['id'], 'binding': slot['binding'], 'fontSize': style['fontSize'],
                          'preferredFontSize': run['preferredFontSize'], 'requiredLines': run['requiredLines'],
                          'lineLimit': style['maxLines'], 'measuredWidth': run['measuredWidth'],
                          'availableWidth': width, 'fits': run['fits'],
                          **({'writingMode': 'vertical', 'charactersPerColumn': style['columnLength']}
                             if style.get('writingMode') == 'vertical' else {}),
                          'fallbackGlyphs': fallback_glyphs(run['value'], style['fontFamily']),
                          'missingGlyphs': missing_glyphs(run['value'], style['fontFamily'])})
        if index < len(gaps):
            y += run['height'] + gaps[index]
    return elements, decisions


def within(box, canvas, margin):
    x, y, w, h = box
    return (x >= margin-1e-8 and y >= margin-1e-8 and w > 0 and h > 0
            and x+w <= canvas[0]-margin+1e-8 and y+h <= canvas[1]-margin+1e-8)


def separated(a, b, gap):
    x1, y1, w1, h1 = a
    x2, y2, w2, h2 = b
    return (x1 + w1 + gap <= x2 or x2 + w2 + gap <= x1
            or y1 + h1 + gap <= y2 or y2 + h2 + gap <= y1)


def frame_options(template, frame, image_box, info, qr_box=None):
    """Try a banner or side column where the actual image aspect warrants it."""
    if qr_box:
        x, y, edge, _ = qr_box
        w, h = template['canvas']
        margin, gap = template['margin'], max(7, template['gap'])
        if not template.get('adaptArtwork', True) and all(
                separated(box, qr_box, template['gap']) for box in (frame, image_box)):
            yield frame, image_box, 'standard'
        if w >= h:
            reserved = ([margin, 38, x-gap-margin, h-margin-38],
                        [x, margin, edge, y-margin-gap], 'qr-column')
        else:
            reserved = ([margin, 43, w-2*margin, y-gap-43],
                        [margin, y, x-gap-margin, edge], 'qr-row')
        if all(within(box, template['canvas'], margin) for box in reserved[:2]):
            yield reserved
            return
    if info and template.get('adaptArtwork', True):
        w, h = template['canvas']
        margin, gap = template['margin'], max(7, template['gap'])
        iw, ih = info['size']
        core = union(info['regions']) if info['regions'] else (0, 0, 1, 1)
        focus_x = (core[0] + core[2])/2
        if iw/ih >= 1.45 and w > h:
            art_h = min(h*.36, (w-2*margin)*ih/iw)
            y = 40
            text_y = y+art_h+gap
            yield ([margin, text_y, w-2*margin, h-margin-text_y],
                   [margin, y, w-2*margin, art_h], 'banner')
        elif iw/ih < .55 and w < h:
            art_w = max(w*.26, min(w*.40, (h-2*margin)*iw/ih))
            left = focus_x <= .5
            yield ([margin+art_w+gap if left else margin, 46, w-2*margin-art_w-gap, h-70],
                   [margin if left else w-margin-art_w, margin, art_w, h-2*margin], 'column')
        if frame[0]+frame[2] <= image_box[0] and focus_x < .42:
            yield ([w-frame[0]-frame[2], *frame[1:]],
                   [w-image_box[0]-image_box[2], *image_box[1:]], 'mirrored')
    yield frame, image_box, 'standard'


def place_zones(zones, slots, frame, art, canvas, margin, gap, mode, tokens, rhythm=False):
    placed_layers, decisions, occupied = [], [], []
    for key, box, stack in [('main', frame[0], frame[1]), *zones]:
        if not within(box, canvas, margin) or any(
                not separated(box, other, gap-1e-8) for other in occupied):
            return None
        if art is not None and not separated(box, art, gap-1e-8):
            return None
        placement = place_text(slots.get(key, []), box, mode, tokens, gap, stack, rhythm)
        if placement is None:
            return None
        layers, runs = placement
        placed_layers.extend(layers)
        decisions.extend(runs)
        occupied.append(box)
    return placed_layers, decisions


def compose_face(template, side, profile, tokens, typography, info=None, qr_box=None):
    face = template[side]
    canvas = template['canvas']
    gap, margin = template['gap'], template['margin']
    image = face['image']
    binding = image_binding(image, profile)
    has_image = bool(resolve({'binding': binding}, profile))
    has_description = bool(resolve({'binding': 'description'}, profile))
    slots = {'main': []}
    zones = [(key, config.get('image', config['plain']) if has_image else config['plain'], config.get('stack', .16))
             for key, config in face.get('zones', {}).items()]
    face_align = face.get('align')
    for slot in face['slots']:
        value = resolve(slot, profile)
        if value is not None:
            role = slot['role'] if has_description else slot.get('withoutDescription', slot['role'])
            placed = {**slot, 'id': f'{side}_{slot["id"]}'}
            if 'align' not in placed and face_align:
                placed['align'] = face_align
            slots.setdefault(slot.get('zone', 'main'), []).append(
                (placed, value, typography[role]))

    for mode in ('compact', 'expanded', 'fit'):
        frame = face['frames']['image' if has_image else 'plain']
        image_box = image['box']
        if mode != 'compact' and has_image:
            frame = face['frames'].get('imageExpanded', frame)
            image_box = image.get('expandedBox', image_box)
        fallback = None
        for candidate, art, composition in frame_options(template, frame, image_box, info, qr_box):
            if has_image and not within(art, canvas, margin):
                continue
            placed = place_zones(zones, slots, (candidate, face.get('stack', .16)),
                                 art if has_image else None, canvas, margin, gap, mode, tokens,
                                 template.get('rhythm') == 'proportional')
            if placed is not None:
                if all(slot['fits'] for slot in placed[1]):
                    image_box = art
                    break
                if fallback is None:
                    fallback = placed, art, composition
        else:
            if fallback is None:
                continue
            placed, image_box, composition = fallback
        break
    else:
        raise ValueError(f'{side}: template text stack exceeds its reserved region')

    text_layers, decisions = placed
    expanded_art = has_image and mode != 'compact' and 'expandedBox' in image
    layers = [element(f'{side}_{mark["id"]}', mark['type'],
                      mark.get('expandedBox', mark['box']) if expanded_art else mark['box'],
                      {**mark.get('style', {}), 'color': color(tokens, mark['color'])})
              for mark in face['decor'] if not has_image or not mark.get('withoutImage')]
    if has_image:
        if composition == 'mirrored':
            for mark in layers:
                mark['x'] = canvas[0]-mark['x']-mark['w']
        if image.get('shape') == 'circle':
            x, y, w, h = image_box
            edge = min(w, h)
            image_box = [x + (w-edge)/2, y + (h-edge)/2, edge, edge]
        crop = automatic_crop(info, *image_box[2:]) if info else {'fit': 'cover'}
        if image.get('fit') == 'contain':
            crop = {'fit': 'contain', 'cropAlignX': 0, 'cropAlignY': image.get('alignY', 0)}
        layers.append(element(f'{side}_image', 'image', image_box, {
            **crop, 'shape': image.get('shape', 'rounded'), 'radius': image['radius'], 'transparentBackground': True,
        }, binding=binding, hideWhenEmpty=True))
    layers.extend(text_layers)
    for z_index, layer in enumerate(layers):
        layer['zIndex'] = z_index
    return {'canvasWidth': canvas[0], 'canvasHeight': canvas[1],
            'backgroundColor': color(tokens, face['background']), 'elements': layers}, {
        'layout': mode, 'composition': composition, 'hasImage': has_image, 'safeMargin': margin, 'slots': decisions,
        'rhythm': template.get('rhythm', 'fixed'),
        'imageAnalysis': info if info else ('asset_unavailable' if has_image else None),
    }


def character_palettes(query=''):
    query = query.casefold().strip()
    return [row for row in read_json(CHARACTER_CATALOG)['palettes']
            if query in ' '.join((row['id'], row['name'], row['category'], *row['tags'])).casefold()]


def palette_tokens(catalog, palette_id):
    if palette_id in catalog['palettes']:
        return catalog['palettes'][palette_id]['tokens']
    palette = next((row for row in character_palettes(palette_id) if row['id'] == palette_id.upper()), None)
    if palette is None:
        raise ValueError(f'Unknown palette: {palette_id}; run list or palettes')
    roles = palette['roles']
    return {'background': roles['canvas'], 'reverse': roles['panel'], 'ink': roles['text'],
            'muted': roles['textMuted'], 'accent': roles['accent'], 'panel': roles['panel'],
            'motif': roles['line']}


def find_card_fonts(query='', language=None, style=None, use=None, portable=False):
    catalogue = read_json(FONT_GUIDE)
    term = query.strip().casefold()
    matches = [font for font in catalogue['fonts']
               if term in f"{font['family']} {font['name']}".casefold()
               and (not language or font['language'] == language)
               and (not style or style in font['styles'])
               and (not use or use in font['uses'])]
    available = []
    for font in matches:
        metadata = source_metadata(font['family'])
        is_portable = font['portable'] or metadata.get('downloaded', False)
        if not portable or is_portable:
            available.append({**font, **metadata, 'portable': is_portable})
    return {'revision': catalogue['revision'], 'matched': len(available), 'fonts': available}


def qr_style(tokens, template_id, options):
    ink, ground = options.get('color'), options.get('backgroundColor')
    mode = options.get('plate', 'on' if ground is not None else 'auto')
    if mode not in ('auto', 'on', 'off'):
        raise ValueError('QR plate must be auto, on or off')
    if mode == 'off' and ground is not None:
        raise ValueError('QR background colour requires a plate or auto mode')
    candidates = [color(tokens, role) for role in ('accent', 'ink', 'reverse', 'background', 'muted')]
    candidates += [0xff000000, 0xffffffff]
    if mode != 'on' and ink is None:
        canvas = color(tokens, 'reverse')
        ink = next(c for c in candidates if qr_contrast(rgba(c), rgba(canvas)) >= 4.5)
    if ink is None and ground is None:
        # On light paper let the tile blend into the card. On dark paper use a
        # light tone from the same palette for a conventional dark-on-light QR.
        ground = color(tokens, 'reverse')
        if luminance(rgba(ground)) < luminance(rgba(color(tokens, 'ink'))):
            ground = color(tokens, 'ink')
    if ink is None or ground is None:
        fixed = ground if ink is None else ink
        choices = [c for c in candidates
                   if qr_contrast(rgba(c), rgba(fixed)) >= 4.5]
        if ink is None:
            ink = choices[0]
        else:
            ground = choices[0]
    ratio = qr_contrast(rgba(ink), rgba(ground))
    if ratio < 4.5:
        raise ValueError(f'QR colours have contrast {ratio:.2f}:1; choose colours with at least 4.5:1')
    radius = options.get('radius', 5 if template_id == 'polaroid' else 0)
    rounding = options.get('roundFactor', .45 if template_id == 'polaroid' else 0)
    if not math.isfinite(radius) or radius < 0 or not 0 <= rounding <= 1:
        raise ValueError('QR radius must be non-negative and module roundness must be 0..1')
    return {'color': ink, 'backgroundColor': 0 if mode == 'off' else ground,
            'radius': radius, 'roundFactor': rounding}


def hex_color(value):
    if not re.fullmatch(r'#?[0-9a-fA-F]{6}', value):
        raise argparse.ArgumentTypeError('use a six-digit RGB colour, e.g. #563676')
    return 0xff000000 | int(value.lstrip('#'), 16)


def instantiate(catalog, template_id, profile, palette_id=None, base=None, qr=False, qr_options=None,
                back_template_id=None, rhythm=None):
    template = catalog['templates'][template_id]
    back_id = back_template_id or template_id
    back_template = catalog['templates'][back_id]
    if template['canvas'] != back_template['canvas']:
        raise ValueError('Front and back presets must have the same canvas dimensions and orientation')
    if rhythm is not None:
        if rhythm not in ('fixed', 'proportional'):
            raise ValueError('rhythm must be fixed or proportional')
        template = {**template, 'rhythm': rhythm}
        back_template = {**back_template, 'rhythm': rhythm}
    presets = {'front': template, 'back': back_template}
    if not isinstance(profile, dict):
        raise ValueError('profile must be a JSON object')
    bindings = {slot['binding'] for side in FACES for slot in presets[side][side]['slots']}
    for side in FACES:
        image = presets[side][side]['image']
        bindings.update(key for key in (image['binding'], image.get('preferBinding')) if key)
    for key in sorted(bindings):
        if key in profile and profile[key] is not None and not isinstance(profile[key], str):
            raise ValueError(f'profile.{key} must be a string')
    if not (profile.get('name') or '').strip():
        raise ValueError('profile.name is required')
    base = Path(base or '.')
    images = {}
    for side in FACES:
        value = resolve({'binding': image_binding(presets[side][side]['image'], profile)}, profile)
        if value:
            try:
                path = asset_path(value, base, profile)
            except ValueError:  # A remote binding can still be compiled without a local assetMap.
                continue
            if path.is_file():
                images[side] = analyze(path)
    theme_rgb = next((img['color'] for img in images.values() if img['color']), None)
    automatic = palette_id in (None, 'auto')
    if automatic:
        palette_id = nearest_palette(theme_rgb, character_palettes()) if theme_rgb else template['palette']
    tokens = palette_tokens(catalog, palette_id)
    design_id = template_id if back_id == template_id else f'{template_id}_{back_id}'
    design = {'version': 'json_card_v1', 'renderer': 'json_card_scene', 'templateId': f'skill_{design_id}',
              'variables': {'aiCustom': True, 'showQr': False}}
    faces = {}
    qr_box = qr_layer = qr_report = None
    qr_options = qr_options or {}
    if qr_options and not qr:
        raise ValueError('QR styling options require --qr')
    if qr:
        from card_layout import arrange_design, prepare_qr
        binding = 'qrValue' if profile.get('qrValue') else 'shareUrl'
        if not isinstance(profile.get(binding), str) or not profile[binding].strip():
            raise ValueError('--qr requires profile.qrValue or profile.shareUrl')
        w,h = back_template['canvas']
        qr_layer = element('back_qr', 'qr', (0, 0, 1, 1), qr_style(tokens, back_id, qr_options),
                           binding=binding, hideWhenEmpty=True)
        prepare_qr(qr_layer, profile[binding], w, qr_options.get('size', 'compact'))
        edge = qr_layer['w']
        qr_layer.update(x=w-back_template['margin']-edge, y=h-back_template['margin']-edge)
        qr_box = [qr_layer[k] for k in ('x', 'y', 'w', 'h')]
        design['variables']['showQr'] = True
    for side in FACES:
        design[side], faces[side] = compose_face(presets[side], side, profile, tokens, catalog['typography'],
                                               images.get(side), qr_box if side == 'back' else None)
    if qr_layer:
        layers = design['back']['elements']
        qr_layer['zIndex'] = len(layers)
        layers.append(qr_layer)
        mode = qr_options.get('plate', 'on' if 'backgroundColor' in qr_options else 'auto')
        design, qr_report = arrange_design(design, profile, base, {'back': {'qrPlate': mode}}, sides=('back',))
    validation = validate(design)
    if not validation['ok']:
        raise ValueError(json.dumps(validation, ensure_ascii=False))
    ready = all(slot['fits'] and not slot['missingGlyphs'] for face in faces.values() for slot in face['slots'])
    return design, {'ok': qr_report is None or qr_report['ok'], 'fitPassed': ready, 'template': template_id,
                    'backTemplate': back_id,
                    'palette': palette_id, 'paletteSource': 'image' if automatic and theme_rgb else
                    ('template' if automatic else 'explicit'), 'themeRGB': theme_rgb, 'faces': faces,
                    'qrLayout': qr_report}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest='command', required=True)
    listing = sub.add_parser('list')
    listing.add_argument('template', nargs='?')
    listing.add_argument('--orientation', choices=('landscape', 'portrait'))
    search = sub.add_parser('palettes')
    search.add_argument('query', nargs='?', default='')
    fonts = sub.add_parser('fonts', help='find installed or downloadable App font families')
    fonts.add_argument('query', nargs='?', default='')
    fonts.add_argument('--language', choices=('chinese', 'japanese', 'korean', 'latin'))
    fonts.add_argument('--style', choices=('sans', 'serif', 'rounded', 'handwritten', 'display',
                                         'condensed', 'pixel', 'mono', 'tech'))
    fonts.add_argument('--use', choices=('body', 'title', 'label', 'signature'))
    fonts.add_argument('--portable', action='store_true', help='only bundled or downloaded portable-renderer fonts')
    build = sub.add_parser('instantiate')
    build.add_argument('template')
    build.add_argument('--back-template', help='use a separate preset for the back, with the same orientation')
    build.add_argument('--profile', required=True)
    build.add_argument('--palette')
    build.add_argument('--qr', action='store_true', help='reserve a protected back QR for the supplied profile URL')
    build.add_argument('--qr-color', type=hex_color, help='module colour in RGB hex')
    build.add_argument('--qr-background', type=hex_color, help='tile colour in RGB hex')
    build.add_argument('--qr-plate', choices=('auto', 'on', 'off'),
                       help='use the card background if scannable, force a plate, or require a plate-free code')
    build.add_argument('--qr-radius', type=float, help='tile corner radius in canvas units (0 for square)')
    build.add_argument('--qr-roundness', type=float, help='module corner rounding from 0 to 1')
    build.add_argument('--qr-size', type=float, help='preferred tile side in canvas units; defaults to compact')
    build.add_argument('--rhythm', choices=('fixed', 'proportional'),
                       help='override the preset block spacing; proportional spaces blocks by type scale')
    build.add_argument('--out', required=True, help='path for the generated design.json')
    build.add_argument('--report', help='optional path for the template fit report')
    args = parser.parse_args(argv)
    try:
        if args.command == 'fonts':
            result = find_card_fonts(args.query, args.language, args.style, args.use, args.portable)
            print(json.dumps(result, ensure_ascii=False, indent=2))
            return 0
        if args.command == 'palettes':
            rows = character_palettes(args.query)
            fields = ('id', 'name', 'category', 'mode')
            result = {'palettes': rows if args.query else [{key: row[key] for key in fields} for row in rows]}
            print(json.dumps(result, ensure_ascii=False, indent=2))
            return 0
        catalog = read_json(CATALOG)
        if args.template and args.template not in catalog['templates']:
            raise ValueError(f'Unknown template: {args.template}; run list')
        back_id = getattr(args, 'back_template', None)
        if back_id and back_id not in catalog['templates']:
            raise ValueError(f'Unknown back template: {back_id}; run list')
        if args.command == 'list':
            result = {'palettes': catalog['palettes']}
            if args.template:
                result['template'] = template_contract(catalog, args.template)
            else:
                result['templates'] = [{'id': key, **{field: value[field] for field in ('label', 'use', 'orientation', 'palette')}}
                                       for key, value in catalog['templates'].items()
                                       if not args.orientation or value['orientation'] == args.orientation]
        else:
            files = [Path(p).resolve() for p in (args.profile, args.out, args.report) if p]
            if len(set(files)) != len(files):
                raise ValueError('Profile, design output and fit report paths must be distinct')
            options = {'color': args.qr_color, 'backgroundColor': args.qr_background, 'plate': args.qr_plate,
                       'radius': args.qr_radius,
                       'roundFactor': args.qr_roundness, 'size': args.qr_size}
            design, result = instantiate(catalog, args.template, read_json(args.profile), args.palette,
                                         Path(args.out).resolve().parent, args.qr,
                                         {k:v for k,v in options.items() if v is not None}, back_template_id=back_id,
                                         rhythm=args.rhythm)
            if result['ok']:
                write_json(args.out, design)
            if args.report:
                write_json(args.report, result)
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0 if result.get('ok', True) else 1
    except (ValueError, OSError) as exc:
        print(json.dumps({'ok': False, 'error': str(exc)}, ensure_ascii=False), file=sys.stderr)
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
