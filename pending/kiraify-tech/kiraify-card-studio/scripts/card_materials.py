"""Reproducible ink treatments for still images, preserving source registration."""
from __future__ import annotations

import hashlib
import re
from math import ceil
from pathlib import Path
from tempfile import TemporaryDirectory

from card_studio import write_json
from card_text import load_font

EFFECTS = {'original': '原图', 'duotone': '双色印刷', 'negative': '双色负片',
           'halftone': '网点套色', 'engraving': '雕刻线', 'silhouette': '单色剪影',
           'contour': '外轮廓', 'sticker': '贴纸白边'}


def add_commands(sub):
    p = sub.add_parser('materials', help='derive registered, transparent print assets and a proof')
    p.add_argument('image')
    p.add_argument('--out', required=True)
    p.add_argument('--effect', choices=EFFECTS, action='append', help='repeat to select, default all')
    p.add_argument('--crop', nargs=4, type=int, metavar=('LEFT', 'TOP', 'RIGHT', 'BOTTOM'))
    p.add_argument('--ink', default='#132757')
    p.add_argument('--paper', default='#fff3d9')
    p.add_argument('--pitch', type=int, default=6)
    p.add_argument('--stroke', type=int, default=6)


def rgb(value):
    if not isinstance(value, str) or not re.fullmatch(r'#[A-Fa-f0-9]{6}', value):
        raise ValueError('Colors must use #RRGGBB')
    return tuple(bytes.fromhex(value[1:]))


def app_print_effect(layout, side, sample_file=None):
    """Compile style.printEffect for one replaceable App image layer."""
    recipe = dict(version=1, mode=layout[side], ink=layout['ink'], paper=layout['paper'])
    recipe.update(layout['appPrint'][side])
    if recipe['mode'] not in EFFECTS or recipe['mode'] == 'original':
        raise ValueError('Choose a print treatment for a replaceable layer')
    if recipe['framing'] not in ('full', 'bust', 'portrait', 'detail'):
        raise ValueError('Unknown print framing')
    for key in ('ink', 'paper', 'rim', 'offsetInk'):
        if key in recipe:
            recipe[key] = int.from_bytes(bytes((255, *rgb(recipe[key]))), 'big')
    if sample_file:
        recipe['sampleFile'] = Path(sample_file).name
    return recipe


def source_image(path, crop=None):
    from card_subject import alpha_footprint
    from PIL import Image, ImageOps
    with Image.open(path) as source:
        if source.width * source.height > 12_000_000 or getattr(source, 'is_animated', False):
            raise ValueError('Use a still image up to 12 megapixels')
        image = ImageOps.exif_transpose(source).convert('RGBA')
    image.info.clear()
    size = image.size
    box = crop if crop is not None else alpha_footprint(image.getchannel('A'))[0]
    if not box or not (0 <= box[0] < box[2] <= size[0] and 0 <= box[1] < box[3] <= size[1]):
        raise ValueError('Empty image or invalid crop in oriented source pixels')
    image = image.crop(box)
    if image.getchannel('A').getextrema()[1] < 32:
        raise ValueError('Crop has no visible artwork')
    return image, {'file': Path(path).name, 'sha256': hashlib.sha256(Path(path).read_bytes()).hexdigest(),
                   'sourceSize': size, 'crop': list(box)}


def outline(alpha, stroke):
    import cv2
    import numpy as np
    from PIL import Image
    dist = cv2.distanceTransform((np.asarray(alpha) < 32).astype('uint8'), cv2.DIST_L2, 5)
    coverage = np.clip(stroke + .5 - dist, 0, 1)
    return Image.fromarray(np.rint(coverage * 255).astype('uint8'))


def treat(image, effect, *, ink='#132757', paper='#fff3d9', pitch=6, stroke=6):
    """Return registered RGBA. Only contour/sticker add a known border to the crop."""
    import numpy as np
    from PIL import Image, ImageChops, ImageFilter, ImageOps
    if effect not in EFFECTS or not 3 <= pitch <= 64 or not 1 <= stroke <= 96:
        raise ValueError('Choose a known effect, pitch 3..64 and stroke 1..96 px')
    dark, light = rgb(ink), rgb(paper)
    alpha = image.getchannel('A')
    if effect == 'original':
        return image.copy()
    if effect in ('sticker', 'contour', 'silhouette'):
        if alpha.getextrema()[0] >= 32:
            raise ValueError(f'{effect} needs a transparent cutout')
        if effect == 'silhouette':
            flat = Image.new('RGBA', image.size, dark)
            flat.putalpha(alpha)
            return flat
        layer = ImageOps.expand(image, stroke+1, (0, 0, 0, 0))
        alpha = layer.getchannel('A')
        mask = outline(alpha, stroke)
        result = Image.new('RGBA', layer.size, light if effect == 'sticker' else dark)
        if effect == 'contour':
            result.putalpha(ImageChops.subtract(mask, alpha))
        else:
            result.putalpha(mask)
            result.alpha_composite(layer)
        return result
    luminance = image.convert('L')
    if effect in ('halftone', 'engraving'):
        # Work in strips. A large input must not allocate several full float RGB planes.
        levels = np.asarray(luminance)
        # Suppress screening along fine ink strokes, e.g. eyelids and hair tips.
        matte = Image.new('L', image.size, 255)
        matte.paste(luminance, mask=alpha)
        detail = ImageChops.difference(matte, matte.filter(ImageFilter.GaussianBlur(pitch*.32)))
        edges = np.asarray(detail.filter(ImageFilter.GaussianBlur(pitch*.18)))
        tones = np.empty_like(levels)
        x = np.arange(image.width, dtype='float32')[None, :] / pitch
        for row in range(0, image.height, 256):
            y = np.arange(row, min(row+256, image.height), dtype='float32')[:, None] / pitch
            tone = levels[row:row+256].astype('float32') / 255
            if effect == 'halftone':
                u, v = (x+y)*.707107, (y-x)*.707107
                screen = .5 + .25*(np.cos(2*np.pi*u) + np.cos(2*np.pi*v))
            else:
                wave = y + .36*x + .32*np.sin(x*.32 + y*.09)
                screen = 2*abs(wave - np.floor(wave) - .5)
            printed = np.clip((tone-screen)*pitch + .5, 0, 1)
            strength = (.35 + 1.45*tone*(1-tone)) * np.clip(1 - edges[row:row+256]/40, .12, 1)
            tones[row:row+256] = np.rint(255 * (tone + strength*(printed-tone)))
        luminance = Image.fromarray(tones)
    if effect == 'negative':
        dark, light = light, dark
    result = ImageOps.colorize(luminance, dark, light).convert('RGBA')
    result.putalpha(alpha)
    return result


def run_command(args):
    from PIL import Image, ImageDraw
    source, profile = source_image(args.image, args.crop)
    effects = list(dict.fromkeys(args.effect or EFFECTS))
    alpha = source.getchannel('A')
    if not args.effect and alpha.getextrema()[0] >= 32:
        effects = [key for key in effects if key not in ('sticker', 'contour', 'silhouette')]
    options = dict(ink=args.ink, paper=args.paper, pitch=args.pitch, stroke=args.stroke)
    dest = Path(args.out).resolve()
    if dest.exists():
        raise ValueError('Use a new material folder')
    dest.parent.mkdir(parents=True, exist_ok=True)
    index = dict(source=profile, options=options, assets={})
    cols = min(4, len(effects))
    sheet = Image.new('RGB', (cols*292+24, ceil(len(effects)/cols)*374+20), '#eeede9')
    draw = ImageDraw.Draw(sheet)
    font = load_font('noto-sans-sc.ttf', {'fontSize': 15, 'fontWeight': 600}, 1)
    with TemporaryDirectory(dir=dest.parent) as tmp:
        folder = Path(tmp)/'materials'
        folder.mkdir()
        for i, key in enumerate(effects):
            tile = treat(source, key, **options)
            filename = key+'.png'
            tile.save(folder/filename)
            index['assets'][key] = dict(file=filename, size=tile.size, padding=(tile.width-source.width)//2)
            x, y = 24 + i%cols*292, 20 + i//cols*374
            draw.rectangle((x,y,x+272,y+321), fill='#a2b1c0' if key in ('contour','sticker','original') else '#faf9f3')
            tile.thumbnail((256, 304), Image.Resampling.LANCZOS)
            sheet.paste(tile, (x+(272-tile.width)//2, y+(322-tile.height)//2), tile.getchannel('A'))
            draw.text((x,y+329), f'{i+1:02d}   {EFFECTS[key]}    /    {key}', font=font, fill='#17243a')
        sheet.save(folder/'proof.png')
        write_json(folder/'materials.json', index)
        folder.rename(dest)
    return {'ok': True, 'out': str(dest), 'effects': effects}
