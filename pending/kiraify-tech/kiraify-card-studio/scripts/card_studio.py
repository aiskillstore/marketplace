#!/usr/bin/env python3
"""Offline Kiraify card validation, Pillow preview, image preparation and comparison."""
from __future__ import annotations

import argparse
import hashlib
import json
import math
import re
import sys
from copy import deepcopy
from pathlib import Path
from unicodedata import normalize

from card_qr import corner_inset, qr_matrix, symbol_image
from card_text import TEXT_LAYOUT_SCALE, clusters, horizontal_layout, metrics_for, missing_glyphs

ROOT = Path(__file__).resolve().parents[1]
VENDOR = ROOT / 'assets/vendor'
# Only these wheels may join sys.path. A glob imported anything dropped into
# assets/vendor and shadowed an installed package of the same name, so each
# entry is pinned by size and SHA-256.
VENDOR_WHEELS = {
    'qrcode-8.2-py3-none-any.whl': {
        'size': 45986,
        'sha256': '16e64e0716c14960108e85d853062c9e8bba5ca8252c0b4d0231b9df4060ff4f',
    },
}


def vendor_wheels():
    """Return verified vendor wheels, refusing unknown or altered files."""
    verified = []
    for name, expected in VENDOR_WHEELS.items():
        wheel = VENDOR / name
        if not wheel.is_file():
            continue
        data = wheel.read_bytes()
        if len(data) != expected['size'] or hashlib.sha256(data).hexdigest() != expected['sha256']:
            raise ValueError(f'Vendor wheel failed verification: {name}')
        verified.append(wheel)
    return verified


for wheel in vendor_wheels():
    sys.path.insert(0, str(wheel))

TYPES = {'text', 'image', 'shape', 'line', 'gradient_rect', 'pattern_rect',
         'circle', 'glow_circle', 'qr', 'polygon', 'craft'}
BINDINGS = {'name', 'title', 'company', 'description', 'avatar', 'phone', 'email',
            'website', 'address', 'frontImageUrl', 'backImageUrl', 'shareUrl',
            'qrValue', 'socialLinks.length'}
STYLE_KEYS = {
    'text': {'color', 'fontSize', 'fontFamily', 'fontWeight', 'italic', 'letterSpacing',
             'height', 'maxLines', 'align', 'strokeWidth', 'strokeColor', 'writingMode',
             'columnLength'},
    'image': {'shape', 'radius', 'fit', 'borderColor', 'borderWidth', 'transparentBackground', 'cropAlignX', 'cropAlignY',
              'portraitEffect'},
    'shape': {'color', 'radius', 'strokeColor', 'strokeWidth'},
    'line': {'color'},
    'gradient_rect': {'kind', 'colors', 'stops', 'begin', 'end', 'center',
                      'gradientRadius', 'radius', 'strokeColor', 'strokeWidth'},
    'pattern_rect': {'kind', 'baseColor', 'lineColor', 'accentColor', 'drawBase',
                     'tileSize', 'spacing', 'opacity', 'lineWidth', 'angle',
                     'radius', 'strokeColor', 'borderWidth'},
    'circle': {'color', 'blur'}, 'glow_circle': {'color', 'blur'},
    'qr': {'color', 'backgroundColor', 'padding', 'radius', 'roundEdges', 'roundFactor', 'fitQuietZone'},
    'polygon': {'sides', 'isStar', 'starRatio', 'turn', 'color', 'colors',
                'strokeColor', 'strokeWidth'},
}


def number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def read_json(path):
    def reject(value):
        raise ValueError(f'Non-finite JSON number: {value}')
    return json.loads(Path(path).read_text(encoding='utf-8'), parse_constant=reject)


def write_json(path, value):
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Path(path).write_text(json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False) + '\n', encoding='utf-8')


def designs(data):
    if isinstance(data, dict) and 'items' in data:
        items = data['items']
        if not isinstance(items, list) or not items:
            raise ValueError('items must be a non-empty list')
        return [(item.get('templateKey', f'item_{i}'), item['design']) for i, item in enumerate(items)]
    if isinstance(data, dict) and 'design' in data:
        data = data['design']
    if not isinstance(data, dict):
        raise ValueError('Expected a JsonCardDesign object')
    return [(data.get('templateId', 'card'), data)]


def validate(data):
    errors, warnings = [], []
    try:
        entries = designs(data)
    except (ValueError, KeyError, TypeError, AttributeError) as exc:
        return {'ok': False, 'errors': [str(exc)], 'warnings': []}
    keys = set()
    def check_colors(value, path):
        if isinstance(value, dict):
            for key, child in value.items():
                at = f'{path}.{key}'
                if (key.lower().endswith('color') and child is not None):
                    if not isinstance(child, int) or isinstance(child, bool) or not 0 <= child <= 0xffffffff:
                        errors.append(f'{at}: expected unsigned ARGB integer')
                elif key.lower().endswith('colors') and child is not None:
                    if not isinstance(child, list) or any(not isinstance(c, int) or isinstance(c, bool) or not 0 <= c <= 0xffffffff for c in child):
                        errors.append(f'{at}: expected ARGB integer array')
                else:
                    check_colors(child, at)
        elif isinstance(value, list):
            for i, child in enumerate(value):
                check_colors(child, f'{path}[{i}]')
    for key, design in entries:
        if not isinstance(key, str) or not key or key in keys:
            errors.append(f'duplicate or empty template key: {key}')
        keys.add(str(key))
        if not isinstance(design, dict):
            errors.append(f'{key}: design must be object')
            continue
        if design.get('version') != 'json_card_v1' or design.get('renderer') != 'json_card_scene':
            errors.append(f'{key}: incorrect version/renderer')
        if design.get('templateId') != key:
            errors.append(f'{key}: templateId mismatch')
        if not isinstance(design.get('variables', {}), dict):
            errors.append(f'{key}.variables: expected object')
        check_colors(design, str(key))
        for side in ('front', 'back'):
            scene = design.get(side)
            path = f'{key}.{side}'
            if not isinstance(scene, dict):
                errors.append(f'{path}: scene required')
                continue
            width, height = scene.get('canvasWidth'), scene.get('canvasHeight')
            if not all(number(v) and 0 < v <= 2048 for v in (width, height)):
                errors.append(f'{path}: positive canvas dimensions <=2048 required')
                continue
            elements = scene.get('elements')
            if not isinstance(elements, list) or len(elements) > 300:
                errors.append(f'{path}.elements: expected list with at most 300 elements')
                continue
            if scene.get('photoFace') and elements:
                errors.append(f'{path}: photoFace must have no overlay elements')
            if scene.get('photoFace') and not scene.get('backgroundImageUrl'):
                errors.append(f'{path}: photoFace requires a background image')
            seen = set()
            for i, e in enumerate(elements):
                ep = f'{path}.elements[{i}]'
                if not isinstance(e, dict):
                    errors.append(f'{ep}: expected object')
                    continue
                eid = e.get('id')
                if not isinstance(eid, str) or not eid or eid in seen:
                    errors.append(f'{ep}: missing/duplicate id')
                seen.add(str(eid))
                if not isinstance(e.get('type'), str) or e.get('type') not in TYPES:
                    errors.append(f'{ep}: unsupported type {e.get("type")}')
                if not all(number(e.get(k)) for k in ('x', 'y', 'w', 'h')) or e.get('w', 0) <= 0 or e.get('h', 0) <= 0:
                    errors.append(f'{ep}: finite x/y and positive w/h required')
                else:
                    if e['w'] > width * 4 or e['h'] > height * 4:
                        errors.append(f'{ep}: element exceeds allocation limit')
                    if e['x'] < 0 or e['y'] < 0 or e['x'] + e['w'] > width + .1 or e['y'] + e['h'] > height + .1:
                        warnings.append(f'{ep}: clipped by canvas; review intentional bleed')
                for k, default in (('rotation', 0), ('zIndex', 0), ('opacity', 1)):
                    v = e.get(k, default)
                    if not number(v) or (k == 'opacity' and not 0 <= v <= 1):
                        errors.append(f'{ep}.{k}: invalid number')
                style = e.get('style', {})
                if not isinstance(style, dict):
                    errors.append(f'{ep}.style: expected object')
                else:
                    for field, value in style.items():
                        if isinstance(value, float) and not math.isfinite(value):
                            errors.append(f'{ep}.style.{field}: non-finite number')
                    for field in ('fontSize', 'height', 'tileSize', 'spacing', 'gradientRadius'):
                        if field in style and (not number(style[field]) or not 0 < style[field] <= 4096):
                            errors.append(f'{ep}.style.{field}: expected positive bounded number')
                    for field in ('maxLines', 'columnLength', 'fontWeight', 'sides'):
                        if field in style and (not isinstance(style[field], int) or isinstance(style[field], bool) or not 0 < style[field] <= 1000):
                            errors.append(f'{ep}.style.{field}: expected positive integer')
                    if e.get('type') == 'qr':
                        for field in ('radius', 'padding', 'roundFactor'):
                            if field in style and (not number(style[field]) or style[field] < 0):
                                errors.append(f'{ep}.style.{field}: expected non-negative number')
                        if number(style.get('roundFactor')) and style['roundFactor'] > 1:
                            errors.append(f'{ep}.style.roundFactor: expected 0..1')
                        for field in ('roundEdges', 'fitQuietZone'):
                            if field in style and not isinstance(style[field], bool):
                                errors.append(f'{ep}.style.{field}: expected boolean')
                binding = e.get('binding')
                if binding and (not isinstance(binding, str) or (binding not in BINDINGS and not re.fullmatch(r'socialLinks\[\d+\]\.(identifier|url|displayName|customIcon)', binding))):
                    errors.append(f'{ep}.binding: unsupported binding {binding}')
        if isinstance(design.get('front'), dict) and isinstance(design.get('back'), dict):
            if any(design['front'].get(k) != design['back'].get(k) for k in ('canvasWidth', 'canvasHeight')):
                errors.append(f'{key}: front/back canvas dimensions must match')
    return {'ok': not errors, 'errors': errors, 'warnings': warnings}


def patch_elements(data, changes):
    report = validate(data)
    if not report['ok']:
        raise ValueError(json.dumps(report, ensure_ascii=False))
    if not all(side in data for side in ('front', 'back')):
        raise ValueError('Patch expects a single unwrapped JsonCardDesign')
    if not isinstance(changes, list) or not changes:
        raise ValueError('Expected a non-empty array of element changes')
    result = deepcopy(data)
    index = {side: {e['id']: e for e in result[side]['elements']} for side in ('front', 'back')}
    allowed = {'x', 'y', 'w', 'h', 'rotation', 'opacity', 'zIndex', 'binding', 'fallback', 'hideWhenEmpty', 'style'}
    for change in changes:
        if not isinstance(change, dict) or set(change) != {'face', 'id', 'set'}:
            raise ValueError('Each change needs face, id and set')
        face, eid, values = change['face'], change['id'], change['set']
        if not isinstance(face, str) or not isinstance(eid, str) or eid not in index.get(face, {}):
            raise ValueError(f'Unknown element: {face}/{eid}')
        if not isinstance(values, dict) or not values or set(values) - allowed:
            raise ValueError(f'{face}/{eid}: patch contains unsupported element fields')
        target = index[face][eid]
        if 'style' in values and not isinstance(values['style'], dict):
            raise ValueError(f'{face}/{eid}: style patch must be an object')
        if 'hideWhenEmpty' in values and type(values['hideWhenEmpty']) is not bool:
            raise ValueError(f'{face}/{eid}: hideWhenEmpty must be a boolean')
        if 'binding' in values and values['binding'] is not None and not isinstance(values['binding'], str):
            raise ValueError(f'{face}/{eid}: binding must be a string or null')
        target.update({key: value for key, value in values.items() if key != 'style'})
        if 'style' in values:
            target['style'] = {**target.get('style', {}), **values['style']}
    report = validate(result)
    if not report['ok']:
        raise ValueError(json.dumps(report, ensure_ascii=False))
    return result


def rgba(value, default=0):
    v = default if value is None else value
    return (v >> 16 & 255, v >> 8 & 255, v & 255, v >> 24 & 255)


def resolve(e, profile):
    binding = e.get('binding')
    value = profile.get(binding) if binding else None
    if binding == 'socialLinks.length':
        value = len(profile.get('socialLinks', []))
    match = re.fullmatch(r'socialLinks\[(\d+)\]\.(\w+)', binding or '')
    if match:
        links = profile.get('socialLinks', [])
        index = int(match[1])
        value = links[index].get(match[2]) if index < len(links) else None
    # App checks emptiness after resolving fallback, including hideWhenEmpty.
    if value is None or (isinstance(value, str) and not value.strip()):
        value = e.get('fallback')
    return value


def asset_path(value, base, profile):
    value = profile.get('assetMap', {}).get(str(value), value)
    if not value:
        raise ValueError('Missing image asset')
    if str(value).startswith(('http:', 'https:', 'data:', 'file:')):
        raise ValueError(f'Use a local image file and assetMap for offline rendering: {value}')
    path = Path(value)
    return path if path.is_absolute() else base / path


def gradient(size, colors, style):
    import numpy as np
    from PIL import Image
    if len(colors) < 2:
        raise ValueError('Gradient requires at least two colors')
    w, h = size
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    xx /= max(w - 1, 1)
    yy /= max(h - 1, 1)
    points = {'topLeft': (0, 0), 'topCenter': (.5, 0), 'topRight': (1, 0),
              'centerLeft': (0, .5), 'center': (.5, .5), 'centerRight': (1, .5),
              'bottomLeft': (0, 1), 'bottomCenter': (.5, 1), 'bottomRight': (1, 1)}
    if style.get('kind', 'linear') == 'radial':
        cx, cy = points.get(style.get('center', 'center'), (.5, .5))
        t = np.sqrt(((xx - cx) * w) ** 2 + ((yy - cy) * h) ** 2) / (min(w, h) * style.get('gradientRadius', .5))
    else:
        x0, y0 = points.get(style.get('begin', 'topLeft'), (0, 0))
        x1, y1 = points.get(style.get('end', 'bottomRight'), (1, 1))
        dx, dy = (x1 - x0) * w, (y1 - y0) * h
        t = ((xx - x0) * w * dx + (yy - y0) * h * dy) / max(dx * dx + dy * dy, 1)
    stops = style.get('stops') or np.linspace(0, 1, len(colors)).tolist()
    if len(stops) != len(colors) or stops[0] < 0 or stops[-1] > 1 or any(a >= b for a, b in zip(stops, stops[1:])):
        raise ValueError('Invalid gradient stops')
    arr = np.array([rgba(c) for c in colors])
    out = np.stack([np.interp(np.clip(t, 0, 1), stops, arr[:, c]) for c in range(4)], axis=-1).astype('uint8')
    return Image.fromarray(out)


def mask_for(size, radius=0, circle=False):
    from PIL import Image, ImageDraw
    mask = Image.new('L', size)
    draw = ImageDraw.Draw(mask)
    box = (0, 0, size[0] - 1, size[1] - 1)
    if circle:
        draw.ellipse(box, fill=255)
    else:
        draw.rounded_rectangle(box, radius=max(0, radius), fill=255)
    return mask


def clip(image, mask):
    from PIL import ImageChops
    image.putalpha(ImageChops.multiply(image.getchannel('A'), mask))
    return image


def image_fit(path, size, contain=False, centering=(.5, .5)):
    from PIL import Image, ImageOps
    with Image.open(path) as source:
        source = ImageOps.exif_transpose(source).convert('RGBA')
        if contain:
            fitted = ImageOps.contain(source, size, method=Image.Resampling.LANCZOS)
            out = Image.new('RGBA', size)
            out.alpha_composite(fitted, (round((size[0] - fitted.width) * centering[0]),
                                         round((size[1] - fitted.height) * centering[1])))
            return out
        return ImageOps.fit(source, size, method=Image.Resampling.LANCZOS, centering=centering)


def text_layer(size, value, style, scale, issues, eid, findings=None):
    from PIL import Image, ImageDraw
    out = Image.new('RGBA', size)
    draw = ImageDraw.Draw(out)
    text = str('' if value is None else value)
    if not text:
        return out
    def record(code, message, **details):
        issues.append(f'{eid}: {message}')
        if findings is not None:
            findings.append({'elementId': eid, 'code': code, **details})

    vertical = style.get('writingMode') == 'vertical'
    if vertical:
        metrics = metrics_for(style, scale)
    else:
        metrics, lines, visible, widest, clipped_top = horizontal_layout(text, style, scale, size)
    if findings is not None:
        family = style.get('fontFamily', 'Noto Sans SC')
        missing = missing_glyphs(text, family)
        if missing:
            record('missing_glyphs', 'font is missing glyphs', fontFamily=family,
                   characters=missing, codePoints=[f'U+{ord(c):04X}' for c in missing])

    def put(text, x, y):
        # A shared baseline preserves ascenders, descenders and Chinese punctuation.
        baseline = y + metrics.baseline
        for run_font, run in metrics.runs(text):
            color = rgba(style.get('color'), 0xff000000)
            draw.text((x, baseline), run, font=run_font, fill=color, anchor='ls',
                      stroke_width=metrics.stroke + metrics.bold,
                      stroke_fill=rgba(style.get('strokeColor'), 0xff000000) if metrics.stroke else color)
            x += run_font.getlength(run) + metrics.spacing

    if vertical:
        font = metrics.font
        rows = style.get('columnLength') or max(1, int(size[1] / metrics.line_height))
        for i, char in enumerate(clusters(normalize('NFC', text).replace('\n', '').replace('\r', ''))):
            col, row = divmod(i, rows)
            x = size[0] - (col + 1) * (font.size + metrics.spacing)
            y = row * metrics.line_height
            if x < 0 or y + font.size > size[1]:
                record('vertical_text_clipped', 'vertical text clipped', firstClippedIndex=i)
                break
            put(char, x, y)
        return out
    visible_count = len(visible)
    if visible_count < len(lines):
        record('text_overflow', 'text ellipsized; review text box', requiredLines=len(lines),
               visibleLines=visible_count, lineLimit=style.get('maxLines', 1), firstClippedLine=visible_count + 1,
               measuredWidestLine=round(widest / scale, 2), availableWidth=round(size[0] / scale, 2),
               requiredHeight=round(metrics.required_height(lines) / scale, 2),
               availableHeight=round(size[1] / scale, 2))
        if not visible:
            visible = [lines[0]]  # Keep a clipped preview of a legacy undersized box.
        tail = list(clusters(visible[-1]))
        while tail and metrics.width(''.join(tail) + '…') > size[0]:
            tail.pop()
        visible[-1] = ''.join(tail).rstrip() + '…'
    if widest > size[0]:
        record('text_too_wide', 'glyph wider than text box', measuredWidth=round(widest / scale, 2),
               availableWidth=round(size[0] / scale, 2), overflowBy=round((widest - size[0]) / scale, 2))
    if clipped_top:
        record('text_ink_clipped', 'glyph extends above the first baseline')
    for i, line in enumerate(visible):
        align = style.get('align', 'left')
        left = metrics.bounds(line)[0]
        width = metrics.width(line)
        x = {'left': 0, 'center': (size[0] - width) / 2, 'right': size[0] - width}.get(align, 0)
        put(line, max(0, x) - left, i * metrics.line_height)
    if style.get('italic'):
        out = out.transform(size, Image.Transform.AFFINE, (1, .15, -size[1] * .075, 0, 1, 0), Image.Resampling.BICUBIC)
    return out


def element_layer(e, profile, base, scale, issues, findings=None, qr_geometry=None):
    from PIL import Image, ImageDraw, ImageFilter
    size = (max(1, round(e['w'] * scale)), max(1, round(e['h'] * scale)))
    if size[0] * size[1] > 24_000_000:
        raise ValueError(f'{e["id"]}: element exceeds 24 megapixel allocation limit')
    out = Image.new('RGBA', size)
    kind, s = e['type'], e.get('style', {})
    if kind == 'craft':
        raise ValueError('craft requires the native Flutter renderer; portable rendering cannot simulate print finishes')
    unknown = set(s) - STYLE_KEYS[kind]
    if unknown:
        raise ValueError(f'{e["id"]}: portable renderer does not implement style keys {sorted(unknown)}; simplify deliberately or use native rendering')
    value = resolve(e, profile)
    if e.get('hideWhenEmpty') and (value is None or str(value).strip() == ''):
        return out
    w, h = size
    box = (0, 0, w - 1, h - 1)
    draw = ImageDraw.Draw(out)
    color = rgba(s.get('color'), 0xff000000)
    radius = s.get('radius', 6 if kind == 'qr' else 0) * scale
    if kind == 'text':
        # Lay out type in logical coordinates at a fixed high resolution before
        # resampling. Rounding font sizes at export scale can change a whole line.
        text_size = tuple(max(1, round(e[key] * TEXT_LAYOUT_SCALE)) for key in ('w', 'h'))
        text_scale = TEXT_LAYOUT_SCALE
        if math.prod(text_size) > 24_000_000:
            text_size, text_scale = size, scale
        out = text_layer(text_size, value, s, text_scale, issues, e['id'], findings)
        if text_size != size:
            out = out.resize(size, Image.Resampling.LANCZOS)
    elif kind == 'image':
        radius = s.get('radius', 18 if s.get('shape', 'rounded') == 'rounded' else 0) * scale
        if value:
            centering = tuple((max(-1, min(1, float(s.get(key, 0)))) + 1) / 2 for key in ('cropAlignX', 'cropAlignY'))
            out = image_fit(asset_path(value, base, profile), size, s.get('fit') == 'contain', centering)
            if not s.get('transparentBackground'):
                ground = Image.new('RGBA', size, (255, 255, 255, 31))
                ground.alpha_composite(out)
                out = ground
        else:
            draw.rectangle(box, fill=(128, 128, 128, 40))
            issues.append(f'{e["id"]}: empty image placeholder')
            if findings is not None:
                findings.append({'elementId': e['id'], 'code': 'empty_image'})
        out = clip(out, mask_for(size, radius, s.get('shape') == 'circle'))
        if s.get('borderWidth', 0) > 0:
            bd = ImageDraw.Draw(out)
            args = {'outline': rgba(s.get('borderColor'), 0xffffffff), 'width': max(1, round(s['borderWidth'] * scale))}
            if s.get('shape') == 'circle':
                bd.ellipse(box, **args)
            else:
                bd.rounded_rectangle(box, radius=radius, **args)
    elif kind == 'shape':
        paint = dict(fill=rgba(s.get('color'), 0xffffffff), outline=rgba(s.get('strokeColor')),
                     width=max(1, round(s.get('strokeWidth', 0) * scale)) if s.get('strokeWidth') else 0)
        if radius:
            draw.rounded_rectangle(box, radius=radius, **paint)
        else:
            draw.rectangle(box, **paint)
    elif kind == 'line':
        draw.line((0, h / 2, w, h / 2) if w >= h else (w / 2, 0, w / 2, h), fill=color, width=max(1, round(1.2 * scale)))
    elif kind in ('circle', 'glow_circle'):
        draw.ellipse(box, fill=color)
        if kind == 'glow_circle':
            out = out.filter(ImageFilter.GaussianBlur(s.get('blur', 24) * scale))
    elif kind == 'gradient_rect':
        if s.get('kind', 'linear') not in ('linear', 'radial'):
            raise ValueError('Portable gradients support linear/radial')
        out = clip(gradient(size, s.get('colors', []), s), mask_for(size, radius))
        if s.get('strokeWidth', 0) > 0:
            ImageDraw.Draw(out).rounded_rectangle(box, radius=radius, outline=rgba(s.get('strokeColor')), width=max(1, round(s['strokeWidth'] * scale)))
    elif kind == 'polygon':
        n = max(3, min(12, s.get('sides', 6)))
        star = s.get('isStar', False)
        points = []
        for i in range(n * (2 if star else 1)):
            angle = (i / (n * (2 if star else 1)) + s.get('turn', .25)) * 2 * math.pi
            r = s.get('starRatio', .48) if star and i % 2 else 1
            points.append((w / 2 + (w - 1) / 2 * r * math.cos(angle), h / 2 + (h - 1) / 2 * r * math.sin(angle)))
        mask = Image.new('L', size)
        ImageDraw.Draw(mask).polygon(points, fill=255)
        out = gradient(size, s['colors'], {}) if len(s.get('colors', [])) >= 2 else Image.new('RGBA', size, color)
        out = clip(out, mask)
        if s.get('strokeWidth', 0) > 0:
            ImageDraw.Draw(out).line(points + points[:1], fill=rgba(s.get('strokeColor'), 0xffffffff), width=max(1, round(s['strokeWidth'] * scale)), joint='curve')
    elif kind == 'pattern_rect':
        pattern = s.get('kind', 'hatch')
        if pattern not in {'dots', 'grid', 'hatch', 'diagonal', 'crossHatch', 'checker', 'bars'}:
            raise ValueError(f'Portable pattern not implemented: {pattern}; use image texture or native rendering')
        if s.get('drawBase'):
            draw.rectangle(box, fill=rgba(s.get('baseColor')))
        tiles = Image.new('RGBA', size)
        td = ImageDraw.Draw(tiles)
        step = max(2, round(s.get('spacing', s.get('tileSize', 18)) * scale))
        lw = max(1, round(s.get('lineWidth', 1) * scale))
        ink = rgba(s.get('lineColor'), 0xff000000)
        if pattern in {'hatch', 'diagonal', 'crossHatch'}:
            diagonal = math.ceil(math.hypot(w, h))
            if (diagonal * 2) ** 2 > 32_000_000:
                raise ValueError('Hatch texture exceeds allocation limit; render at a lower width')
            field = Image.new('RGBA', (diagonal * 2, diagonal * 2))
            fd = ImageDraw.Draw(field)
            for x in range(0, field.width, step):
                fd.line((x, 0, x, field.height), fill=ink, width=lw)
                if pattern == 'crossHatch':
                    fd.line((0, x, field.width, x), fill=ink, width=lw)
            field = field.rotate(s.get('angle', 28), resample=Image.Resampling.BICUBIC)
            tiles = field.crop(((field.width - w) // 2, (field.height - h) // 2, (field.width + w) // 2, (field.height + h) // 2))
        else:
            for x in range(0, w, step):
                for y in range(0, h, step):
                    if pattern == 'dots':
                        td.ellipse((x, y, x + lw * 2, y + lw * 2), fill=ink)
                    elif pattern == 'checker' and (x // step + y // step) % 2 == 0:
                        td.rectangle((x, y, x + step - 1, y + step - 1), fill=ink)
                if pattern in {'grid', 'bars'}:
                    td.line((x, 0, x, h), fill=ink, width=lw)
            if pattern == 'grid':
                for y in range(0, h, step):
                    td.line((0, y, w, y), fill=ink, width=lw)
        tiles.putalpha(tiles.getchannel('A').point(lambda a: round(a * s.get('opacity', .16))))
        out.alpha_composite(tiles)
        out = clip(out, mask_for(size, radius))
        if s.get('borderWidth', 0) > 0:
            ImageDraw.Draw(out).rounded_rectangle(box, radius=radius, outline=rgba(s.get('strokeColor')), width=max(1, round(s['borderWidth'] * scale)))
    elif kind == 'qr':
        if value:
            matrix = qr_matrix(value)
            ground = rgba(s.get('backgroundColor'), 0xffffffff)
            transparent_plate = s.get('backgroundColor') == 0
            if transparent_plate:
                radius = 0
            pad = round(s.get('padding', 0) * scale)
            side = min(w,h)
            inset = math.ceil(corner_inset(side, radius))
            count = len(matrix)
            edge = side - 2*inset
            if not s.get('fitQuietZone'):
                edge = min(edge, (side-2*pad)*count//(count-8))
            if edge < 2*count:
                raise ValueError(f'{e["id"]}: QR is too small for reliable scanning')
            if qr_geometry is not None:
                qr_geometry.update(size=size, edge=edge, quiet=round(4*edge/count))
            if findings is not None:
                from card_review import qr_contrast
                if (ground[3] != 255 and not transparent_plate) or e.get('opacity', 1) < 1:
                    findings.append({'elementId': e['id'], 'code': 'qr_transparent_background'})
                ratio = qr_contrast(color, ground)
                if color[3] < 255 or (not transparent_plate and ratio < 4.5):
                    findings.append({'elementId': e['id'], 'code': 'qr_low_contrast', 'contrastRatio': round(ratio, 2)})
            out = clip(Image.new('RGBA', size, ground), mask_for(size, radius))
            rounding = s.get('roundFactor', 1 if s.get('roundEdges') else 0)
            qr = symbol_image(matrix, math.ceil(edge/count), color, ground, rounding)
            qr = qr.resize((edge, edge), Image.Resampling.NEAREST)
            out.paste(qr, ((w-edge)//2, (h-edge)//2))
    if e.get('opacity', 1) != 1:
        out.putalpha(out.getchannel('A').point(lambda a: round(a * e['opacity'])))
    if e.get('rotation', 0):
        out = out.rotate(-e['rotation'], expand=True, resample=Image.Resampling.BICUBIC)
    return out


def layer_origin(e, layer, scale):
    return (round((e['x'] + e['w'] / 2) * scale - layer.width / 2),
            round((e['y'] + e['h'] / 2) * scale - layer.height / 2))


def render_scene(scene, profile, base, width, issues, findings=None, rules=None):
    from PIL import Image, ImageDraw
    rules = rules or {}
    scale = width / scene['canvasWidth']
    size = (width, round(scene['canvasHeight'] * scale))
    if size[0] * size[1] > 24_000_000:
        raise ValueError('Preview exceeds 24 megapixels')
    if scene.get('craftOverlay') or scene.get('borderGradientColors') or scene.get('borderStyle', 'solid') != 'solid':
        raise ValueError('Scene finish/gradient border/dashed border requires native renderer')
    outline = mask_for(size, max(size) * 3.18 / 85.60)
    out = Image.new('RGBA', size, rgba(scene.get('backgroundColor'), 0xffffffff))
    if len(scene.get('backgroundGradientColors', [])) >= 2:
        out.alpha_composite(gradient(size, scene['backgroundGradientColors'], {}))
    if scene.get('backgroundImageUrl'):
        out.alpha_composite(image_fit(asset_path(scene['backgroundImageUrl'], base, profile), size, scene.get('containBackground', False)))
        if not scene.get('photoFace'):
            issues.append('Background image uses portable compositing; Flutter may apply additional shading')
    if not scene.get('photoFace'):
        review = None
        if findings is not None:
            from card_layout import alignment_findings, subject_zones
            from card_review import SceneReview
            from card_subject import analyze
            review = SceneReview(findings, rgba, rules.get('bodyTextMinContrast', 4.5), outline)
            zones = subject_zones(scene, profile, base, rules)
            faces = subject_zones(scene, profile, base, rules, faces_only=True) if rules.get('protectFaces') else {}
            findings.extend(alignment_findings(scene['elements'], rules.get('groups', [])+rules.get('alignments', [])))
            def protect_subject(eid, silhouette=None, origin=(0, 0)):
                if silhouette is not None:
                    painted = silhouette.getbbox()
                    if painted:
                        x, y = origin
                        l, t, r, b = painted
                        review.protect(eid, 'subject_overlap', (x+l, y+t, x+r, y+b), silhouette.crop(painted))
                for code, regions in (('subject_overlap', {} if silhouette is not None else zones), ('face_occlusion', faces)):
                    for box in regions.get(eid, []):
                        bounds = (math.floor(box[0]*scale), math.floor(box[1]*scale),
                                  math.ceil(box[2]*scale), math.ceil(box[3]*scale))
                        review.protect(eid, code, bounds)
            protect_subject('$background')
        for e in sorted(scene['elements'], key=lambda v: v.get('zIndex', 0)):
            qr_geometry = {}
            layer = element_layer(e, profile, base, scale, issues, findings, qr_geometry)
            x, y = layer_origin(e, layer, scale)
            if review is not None:
                decorative = not e.get('binding') and e['type'] == 'text' and e['id'] in rules.get('decorativeText', ())
                review.observe(e, layer, x, y, out, decorative)
                silhouette = None
                value = resolve(e, profile) if e['type'] == 'image' else None
                if value and (rules.get('reviewSubjects') or e['id'] in rules.get('bottomSubjects', ())):
                    info = analyze(asset_path(value, base, profile))
                    review.subject_framing(e, info, layer, x, y, scale, e['id'] in rules.get('bottomSubjects', ()),
                                           rules.get('regions', {}).get(e['id'], ()))
                    if info['method'] == 'alpha' and e['id'] not in rules.get('regions', {}):
                        silhouette = layer.getchannel('A').point(lambda a: 255 if a >= 32 else 0)
                protect_subject(e['id'], silhouette, (x, y))
                if qr_geometry:
                    review.protect_qr(e, out, x=x, y=y, **qr_geometry)
            out.alpha_composite(layer, (x, y))
    if scene.get('borderWidth', 0) > 0:
        ImageDraw.Draw(out).rounded_rectangle((0, 0, size[0] - 1, size[1] - 1), radius=0,
            outline=rgba(scene.get('borderColor')), width=max(1, round(scene['borderWidth'] * scale)))
    if findings is not None and not scene.get('photoFace') and any(g[1].startswith('qr_') for g in review.guards):
        from PIL import ImageChops
        obstruction = ImageChops.invert(outline)
        if scene.get('borderWidth', 0) > 0:
            ImageDraw.Draw(obstruction).rectangle((0, 0, size[0]-1, size[1]-1), outline=255,
                                                  width=max(1, round(scene['borderWidth']*scale)))
        review.check_guards('$cardEdge', 'border', obstruction, 0, 0)
    return clip(out, outline)


def render(path, out_dir, profile=None, width=1360, rules=None, ir=None, *, strict=False):
    from PIL import Image
    data = read_json(path)
    report = validate(data)
    if not report['ok']:
        raise ValueError(json.dumps(report, ensure_ascii=False))
    profile = profile or {}
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    results = []
    for key, design in designs(data):
        face_rules = rules or {}
        if ir is not None:
            from design_ir import review_rules
            face_rules = review_rules(design, ir, face_rules)
        safe = re.sub(r'[^a-zA-Z0-9_-]', '_', key)
        issues = []
        fronts = []
        files = {}
        findings = []
        for side in ('front', 'back'):
            face_findings = []
            face = render_scene(design[side], profile, Path(path).resolve().parent, width, issues, face_findings,
                                face_rules.get(side))
            findings.extend({'face': side, **finding} for finding in face_findings)
            file = out_dir / f'{safe}-{side}.png'
            face.save(file, dpi=(300, 300))
            files[side] = str(file.resolve())
            fronts.append(face)
        gap = max(16, width // 30)
        sheet = Image.new('RGBA', (width * 2 + gap * 3, max(f.height for f in fronts) + gap * 2), '#e9e8e4')
        for i, face in enumerate(fronts):
            sheet.alpha_composite(face, (gap + i * (width + gap), gap))
        file = out_dir / f'{safe}-preview.png'
        sheet.convert('RGB').save(file)
        files['preview'] = str(file.resolve())
        results.append({'templateId': key, 'files': files, 'warnings': issues,
                        'layoutReview': {'ok': not findings, 'findings': findings}})
    final = {**report, 'renderer': 'pillow-portable', 'appPixelParity': False,
             'sourceSha256': hashlib.sha256(Path(path).read_bytes()).hexdigest(), 'items': results}
    if strict:
        final['ok'] = all(item['layoutReview']['ok'] for item in results)
    write_json(out_dir / 'render-report.json', final)
    return final


def inspect_image(path, out_dir, crop=None, quad=None, size=None):
    from PIL import Image, ImageOps
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    with Image.open(path) as original:
        image = ImageOps.exif_transpose(original).convert('RGB')
    original_size = image.size
    if crop:
        if not (0 <= crop[0] < crop[2] <= image.width and 0 <= crop[1] < crop[3] <= image.height):
            raise ValueError('Crop must be left,top,right,bottom inside image')
        image = image.crop(crop)
    if quad:
        if not size:
            raise ValueError('--quad requires --size WIDTH HEIGHT')
        if any(not number(v) for v in quad) or not all(0 <= quad[i] <= (image.width if i % 2 == 0 else image.height) for i in range(8)):
            raise ValueError('Quad coordinates must be finite and inside the image')
        if not all(0 < v <= 4096 for v in size):
            raise ValueError('Perspective output dimensions must be 1..4096')
        tl, tr, br, bl = [quad[i:i+2] for i in range(0, 8, 2)]
        image = image.transform(tuple(size), Image.Transform.QUAD, tl + bl + br + tr, Image.Resampling.BICUBIC)
    image.save(out_dir / 'reference.png')
    thumb = image.copy()
    thumb.thumbnail((1600, 1600))
    thumb.save(out_dir / 'inspection.png')
    colors = image.resize((128, 128)).quantize(colors=8).convert('RGB').getcolors(16384)
    colors.sort(reverse=True)
    qr = {'status': 'not_available', 'values': []}
    try:
        import cv2
        import numpy as np
        value, _, _ = cv2.QRCodeDetector().detectAndDecode(np.asarray(image))
        qr = {'status': 'decoded' if value else 'not_detected', 'values': [value] if value else []}
    except ImportError:
        pass
    except Exception as exc:
        qr = {'status': 'error', 'values': [], 'detail': str(exc)}
    report = {'source': Path(path).name, 'sourceSha256': hashlib.sha256(Path(path).read_bytes()).hexdigest(),
              'originalSize': original_size, 'preparedSize': image.size,
              'crop': crop, 'quadTL_TR_BR_BL': quad,
              'palette': [{'rgb': list(rgb), 'argb': 0xff000000 | rgb[0] << 16 | rgb[1] << 8 | rgb[2], 'fraction': count / 16384} for count, rgb in colors],
              'reference': str((out_dir / 'reference.png').resolve()),
              'qrDecode': qr,
              'semanticParser': 'Use conversation vision on inspection.png; this script does not perform OCR or infer layers.'}
    write_json(out_dir / 'image-analysis.json', report)
    return report


def compare(reference, candidate, out_dir):
    import numpy as np
    from PIL import Image, ImageChops, ImageEnhance, ImageOps
    with Image.open(reference) as source:
        a = ImageOps.exif_transpose(source).convert('RGB')
    with Image.open(candidate) as source:
        b = ImageOps.exif_transpose(source).convert('RGB')
    if abs((a.width / a.height) / (b.width / b.height) - 1) > .01:
        raise ValueError('Crop/rectify reference to card bounds before comparison (aspect mismatch >1%)')
    a = a.resize(b.size, Image.Resampling.LANCZOS)
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    Image.blend(a, b, .5).save(out_dir / 'overlay.png')
    ImageEnhance.Contrast(ImageChops.difference(a, b)).enhance(3).save(out_dir / 'difference.png')
    delta = np.asarray(a).astype(float) - np.asarray(b).astype(float)
    report = {'maeRGB': float(np.abs(delta).mean()), 'rmseRGB': float(np.sqrt((delta ** 2).mean())),
              'note': 'Pixel differences only; not a semantic similarity score or evidence of faithful OCR.'}
    write_json(out_dir / 'comparison.json', report)
    return report


def make_portrait_blocks(source_path, output_path, detail=None):
    from importlib.util import module_from_spec, spec_from_file_location

    from PIL import Image

    source_path, output_path = Path(source_path).resolve(), Path(output_path).resolve()
    if source_path == output_path or output_path.suffix.lower() != '.png':
        raise ValueError('分色剪影须输出到另一个 PNG 文件。')
    algorithm = Path(__file__).with_name('portrait_blocks.py')
    if not algorithm.is_file():
        algorithm = ROOT.parent.parent.parent / 'backend/code/services/portrait_blocks.py'
    spec = spec_from_file_location('kiraify_portrait_blocks', algorithm)
    blocks = module_from_spec(spec)
    spec.loader.exec_module(blocks)
    detail = blocks.DEFAULT_DETAIL if detail is None else detail
    with Image.open(source_path) as source:
        rendered = blocks.color_blocks(blocks.portrait_source(source), detail)
    output_path.parent.mkdir(parents=True, exist_ok=True)
    rendered.save(output_path, 'PNG', compress_level=2)
    return {'ok': True, 'output': str(output_path), 'size': rendered.size,
            'portraitEffect': blocks.portrait_effect_style(str(source_path), detail)}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest='command', required=True)
    sub.add_parser('doctor')
    sub.add_parser('font-sources', help='list official source and download URLs for portable fonts')
    font_download = sub.add_parser('fetch-fonts', help='download selected portable families from upstream')
    font_download.add_argument('families', nargs='+')
    from grammar_engine import add_commands
    add_commands(sub)
    from card_materials import add_commands as add_material_commands
    add_material_commands(sub)
    prints = sub.add_parser('print-card', help='compose a two-sided print layout and verify its V2 draft')
    prints.add_argument('--style', choices=read_json(ROOT/'grammar/print-layouts.json'), required=True)
    prints.add_argument('--profile', required=True)
    prints.add_argument('--character-name', required=True)
    prints.add_argument('--wordmark', required=True)
    prints.add_argument('--portrait-box', nargs=4, type=int, metavar=('LEFT','TOP','RIGHT','BOTTOM'))
    prints.add_argument('--detail-box', nargs=4, type=int, metavar=('LEFT','TOP','RIGHT','BOTTOM'))
    prints.add_argument('--credit', help='artist and source URL, for the local manifest')
    prints.add_argument('--out', required=True)
    example = sub.add_parser('print-example', help='rebuild an included illustrated card offline')
    example.add_argument('--style', choices=read_json(ROOT/'assets/examples/sketchbook/catalog.json'), required=True)
    example.add_argument('--out', required=True)
    draft = sub.add_parser('print-draft', help='prepare a private hand-drawn template without uploading')
    draft.add_argument('folder', help='print-card output directory')
    draft.add_argument('--urls', help='JSON mapping local asset names and preview slots to uploaded HTTPS URLs')
    draft.add_argument('--out', required=True)
    sheet = sub.add_parser('print-sheet', help='compare print-card drafts as one two-sided PNG sheet')
    sheet.add_argument('folders', nargs='+')
    sheet.add_argument('--title', default='分层名片构图对照')
    sheet.add_argument('--out', required=True)
    check = sub.add_parser('validate')
    check.add_argument('json')
    patch = sub.add_parser('patch', help='patch named elements of a single card')
    patch.add_argument('json')
    patch.add_argument('--changes', required=True)
    patch.add_argument('--out', required=True)
    draw = sub.add_parser('render')
    draw.add_argument('json')
    draw.add_argument('--out', required=True)
    draw.add_argument('--profile')
    draw.add_argument('--rules', help='optional face-specific protected region overrides')
    draw.add_argument('--ir', help='design-ir.json for a grammar-generated card')
    draw.add_argument('--width', type=int, default=1360)
    draw.add_argument('--strict', action='store_true', help='return failure when visual layout findings are present')
    layers = sub.add_parser('layers', help='export and re-open a V2 .kiraify draft from one editable design')
    layers.add_argument('json')
    layers.add_argument('--profile')
    layers.add_argument('--plan', help='per-face mapping of artwork element IDs to positive depths')
    layers.add_argument('--out', required=True, help='new or empty output directory')
    arrange = sub.add_parser('arrange', help='align selected layers and resolve collisions with subjects and QR codes')
    arrange.add_argument('json')
    arrange.add_argument('--out', required=True)
    arrange.add_argument('--profile')
    arrange.add_argument('--rules')
    arrange.add_argument('--ir', help='design-ir.json for a grammar-generated card')
    arrange.add_argument('--report')
    arrange.add_argument('--face', choices=['front', 'back'])
    inspect = sub.add_parser('inspect')
    inspect.add_argument('image')
    inspect.add_argument('--out', required=True)
    inspect.add_argument('--crop', type=int, nargs=4)
    inspect.add_argument('--quad', type=float, nargs=8)
    inspect.add_argument('--size', type=int, nargs=2)
    blocks = sub.add_parser('portrait-blocks', help='convert a transparent portrait, default detail 50')
    blocks.add_argument('image')
    blocks.add_argument('--out', required=True)
    blocks.add_argument('--detail', type=int)
    diff = sub.add_parser('compare')
    diff.add_argument('reference')
    diff.add_argument('candidate')
    diff.add_argument('--out', required=True)
    args = parser.parse_args(argv)
    try:
        if args.command in ('grammars', 'compose'):
            from grammar_engine import run_command
            result = run_command(args)
        elif args.command in ('font-sources', 'fetch-fonts'):
            from card_fonts import fetch_fonts, list_sources
            result = list_sources() if args.command == 'font-sources' else fetch_fonts(args.families)
        elif args.command == 'materials':
            from card_materials import run_command
            result = run_command(args)
        elif args.command == 'print-card':
            from print_cards import run_command
            result = run_command(args)
        elif args.command in ('print-example', 'print-draft'):
            from print_templates import run_command
            result = run_command(args)
        elif args.command == 'print-sheet':
            from print_cards import proof_sheet
            result = proof_sheet(args)
        elif args.command == 'doctor':
            from importlib.metadata import PackageNotFoundError, version
            from importlib.util import find_spec

            import numpy
            import PIL
            import qrcode  # noqa: F401  importing proves the bundled wheel loads
            from card_subject import face_detectors
            # OpenCV is optional: its absence downgrades face detection and QR
            # decoding, so report the version rather than only its presence.
            try:
                import cv2
                opencv = cv2.__version__
            except ImportError:
                opencv = None
            try:
                qr = f'qrcode {version("qrcode")}'
            except PackageNotFoundError:
                qr = 'qrcode (version unavailable)'
            result = {'ok': True, 'python': sys.version.split()[0], 'Pillow': PIL.__version__,
                      'numpy': numpy.__version__, 'opencv': opencv, 'qr': qr,
                      'vendorWheels': [p.name for p in vendor_wheels()],
                      'faceDetectors': list(face_detectors()), 'grammarValidator': find_spec('jsonschema') is not None,
                      'fonts': [p.name for p in (ROOT / 'assets/fonts').glob('*.ttf')],
                      'imageGeneration': 'provided by host conversation tools; not by this script'}
            if not result['faceDetectors']:
                result['warnings'] = ['Face detection unavailable. Install scripts/requirements.txt or mark face regions manually.']
        elif args.command == 'validate':
            result = validate(read_json(args.json))
        elif args.command == 'patch':
            if Path(args.out).resolve() in (Path(args.json).resolve(), Path(args.changes).resolve()):
                raise ValueError('Use a new path for the patched design')
            patched = patch_elements(read_json(args.json), read_json(args.changes))
            write_json(args.out, patched)
            result = {**validate(patched), 'design': str(Path(args.out).resolve())}
        elif args.command == 'render':
            if not 128 <= args.width <= 4096:
                raise ValueError('--width must be 128..4096')
            result = render(args.json, args.out, read_json(args.profile) if args.profile else None, args.width,
                            read_json(args.rules) if args.rules else None, read_json(args.ir) if args.ir else None,
                            strict=args.strict)
        elif args.command == 'layers':
            from card_layers import export_layers
            result = export_layers(args.json, args.out, read_json(args.profile) if args.profile else {},
                                   read_json(args.plan) if args.plan else {})
        elif args.command == 'arrange':
            from card_layout import arrange_design
            paths = [Path(v).resolve() for v in (args.json, args.profile, args.rules, args.ir, args.out, args.report) if v]
            if len(paths) != len(set(paths)):
                raise ValueError('Use distinct paths for inputs, arranged design and report')
            source, dest = Path(args.json).resolve(), Path(args.out).resolve()
            original = read_json(source)
            rules = read_json(args.rules) if args.rules else {}
            if args.ir:
                from design_ir import review_rules
                rules = review_rules(original, read_json(args.ir), rules)
            arranged, result = arrange_design(original, read_json(args.profile) if args.profile else {},
                                              source.parent, rules,
                                              (args.face,) if args.face else ('front', 'back'))
            if result['ok']:
                write_json(dest, arranged)
            if args.report:
                write_json(args.report, result)
        elif args.command == 'inspect':
            result = inspect_image(args.image, args.out, args.crop, args.quad, args.size)
        elif args.command == 'portrait-blocks':
            result = make_portrait_blocks(args.image, args.out, args.detail)
        else:
            result = compare(args.reference, args.candidate, args.out)
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 0 if result.get('ok', True) else 1
    except Exception as exc:
        print(json.dumps({'ok': False, 'error': str(exc)}, ensure_ascii=False), file=sys.stderr)
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
