"""Offline subject bounds, crop projection and palette matching for card art."""
from functools import lru_cache
from math import cos, radians, sin
from pathlib import Path
from statistics import median

from PIL import Image, ImageChops, ImageFilter, ImageOps


def longest_run(line):
    import numpy as np
    edges = np.flatnonzero(np.diff(np.r_[False, line, False]))
    return int((edges[1::2]-edges[::2]).max(initial=0))


def alpha_footprint(alpha):
    """Find visible art without treating a transparent halo as its footprint."""
    import numpy as np
    pixels = np.asarray(alpha)
    strong = pixels >= 32
    if not strong.any():
        return None, False
    soft = pixels >= 8
    # Keep soft detail connected to visible ink, and retain small detached
    # marks with visible ink of their own. A single faint stray pixel is noise.
    mask = Image.fromarray(strong.astype('uint8') * 255)
    nearby = np.asarray(mask.filter(ImageFilter.MaxFilter(5))) > 0
    visible = strong | (soft & nearby)
    rows = np.flatnonzero(visible.any(axis=1))
    columns = np.flatnonzero(visible.any(axis=0))
    left, top, right, bottom = (int(v) for v in (columns.min(), rows.min(), columns.max()+1, rows.max()+1))
    # A waist cut has a substantial continuous horizontal run at the base.
    # Compare to the visible subject width so source padding does not matter.
    bottom_rows = strong[max(top, bottom-3):bottom, left:right]
    cut = False
    if bottom_rows.size and (right-left) >= 12:
        cut = longest_run(bottom_rows.any(axis=0)) >= .52*(right-left)
    return (left, top, right, bottom), cut


def source_framing(alpha, footprint, bottom_cut):
    """Describe likely input truncation independently of later card framing."""
    import numpy as np
    # Check the original alpha. Trimming the padding can leave a rectangular
    # export entirely opaque, although the input was a cutout.
    if sum(alpha.histogram()[:32]) < alpha.width*alpha.height*.02:
        return {'detection': 'opaque_or_unknown', 'probableCutEdges': []}
    left, top, right, bottom = footprint
    xspan, yspan = right-left, bottom-top
    solid = np.asarray(alpha) >= 96
    lengths = {'top': longest_run(solid[0]), 'right': longest_run(solid[:, -1]),
               'bottom': longest_run(solid[-1]), 'left': longest_run(solid[:, 0])}
    spans = {'top': xspan, 'right': yspan, 'bottom': xspan, 'left': yspan}
    frame_cuts = [edge for edge, length in lengths.items() if length >= max(8, spans[edge]*.10)]
    # A previously cropped cutout may have been pasted into transparent
    # padding. A flat waist edge still provides a useful bottom-cut signal.
    cuts = frame_cuts + (['bottom'] if bottom_cut and 'bottom' not in frame_cuts else [])
    return {'detection': 'cutout_alpha', 'probableCutEdges': cuts, 'sourceFrameEdges': frame_cuts,
            'solidRunsAtSourceEdgePx': lengths}


def union(boxes):
    return (min(b[0] for b in boxes), min(b[1] for b in boxes),
            max(b[2] for b in boxes), max(b[3] for b in boxes))


def normalized(box, size, pad=0):
    x, y, r, b = box
    w, h = size
    return (max(0, x / w - pad), max(0, y / h - pad),
            min(1, r / w + pad), min(1, b / h + pad))


@lru_cache(maxsize=1)
def face_detectors():
    try:
        import cv2
    except ImportError:
        return {}
    # Some OpenCV builds expose QR decoding without the cascade API.
    if not hasattr(cv2, 'CascadeClassifier'):
        return {}
    paths = {'portrait': Path(cv2.data.haarcascades) / 'haarcascade_frontalface_default.xml',
             'illustration': Path(__file__).resolve().parents[1] / 'assets/vendor/lbpcascade_animeface.xml'}
    models = {key: cv2.CascadeClassifier(str(path)) for key, path in paths.items()}
    if any(model.empty() for model in models.values()):
        raise ValueError('Missing OpenCV face cascade in the installation or Skill assets')
    return models


def detect_faces(rgb):
    models = face_detectors()
    if not models or min(rgb.size) < 24:
        return []
    import cv2
    import numpy as np
    gray = cv2.equalizeHist(np.asarray(rgb.convert('L')))
    faces = []
    for model in models.values():
        for x,y,w,h in model.detectMultiScale(gray, scaleFactor=1.1, minNeighbors=5, minSize=(24, 24)):
            box = normalized((x, y, x+w, y+h), rgb.size, .035)
            if box not in faces:
                faces.append(box)
    return faces


def salient_bounds(rgb):
    # Compare to the median border colour on simple backgrounds. On textured
    # artwork use concentrations of local detail, ignoring the image boundary.
    thumb = rgb.copy()
    thumb.thumbnail((96, 96))
    w, h = thumb.size
    border = [thumb.getpixel((x, y)) for x in range(w) for y in (0, h-1)]
    border.extend(thumb.getpixel((x, y)) for y in range(h) for x in (0, w-1))
    bg = tuple(round(median(c)) for c in zip(*border))
    delta = ImageChops.difference(thumb, Image.new('RGB', thumb.size, bg))
    channels = delta.split()
    distance = ImageChops.lighter(ImageChops.lighter(channels[0], channels[1]), channels[2])
    if median(max(abs(c-b) for c, b in zip(pixel, bg)) for pixel in border) < 25:
        bounds = distance.point(lambda v: 255 if v > 36 else 0).filter(ImageFilter.MedianFilter(3)).getbbox()
        return ('foreground', normalized(bounds, thumb.size, .025)) if bounds else ('flat', None)
    detail = ImageChops.difference(thumb.convert('L'), thumb.convert('L').filter(ImageFilter.GaussianBlur(3)))
    detail = detail.filter(ImageFilter.BoxBlur(max(1, min(w, h) // 18)))
    peak = detail.getextrema()[1]
    if peak < 4:
        return 'flat', None
    bounds = detail.point(lambda v: 255 if v >= peak * .62 else 0).getbbox()
    return 'detail', normalized(bounds, thumb.size, .065)


def representative_color(rgba, region):
    import numpy as np
    w, h = rgba.size
    if region:
        x, y, r, b = region
        rgba = rgba.crop((int(x*w), int(y*h), max(int(x*w)+1, round(r*w)), max(int(y*h)+1, round(b*h))))
    rgba.thumbnail((72, 72))
    samples = np.asarray(rgba)
    pixels = samples[samples[:, :, 3] >= 96, :3]
    if len(pixels) == 0:
        return None
    strip = Image.fromarray(pixels.reshape(1, -1, 3))
    colors = strip.quantize(colors=8).convert('RGB').getcolors(len(pixels))
    def score(item):
        count, rgb = item
        # Prefer coloured fabric/hair to a large expanse of neutral paper.
        return count * (.15 + (max(rgb)-min(rgb)) / 80)
    return max(colors, key=score)[1]


@lru_cache(maxsize=32)
def _analyze(path, mtime, length):
    with Image.open(path) as source:
        image = ImageOps.exif_transpose(source).convert('RGBA')
    size = image.size
    source_alpha = image.getchannel('A')
    painted, bottom_cut = alpha_footprint(source_alpha)
    visible_bounds = normalized(painted, size) if painted else None
    image.thumbnail((512, 512), Image.Resampling.LANCZOS)
    alpha = image.getchannel('A')
    opaque = alpha.point(lambda a: 255 if a >= 32 else 0)
    visible = opaque.getbbox()
    if not visible:
        return {'size': size, 'regions': [], 'faces': [], 'method': 'transparent', 'color': None}
    import numpy as np
    weights = np.asarray(alpha, dtype=float)/255
    rows, columns = weights.sum(axis=1), weights.sum(axis=0)
    mass = columns.sum()
    centroid = [(column+.5) @ values / (mass*len(values)) for column, values in
                ((np.arange(len(columns)), columns), (np.arange(len(rows)), rows))]
    rgb = Image.new('RGB', image.size, 'white')
    rgb.paste(image, mask=alpha)
    faces = detect_faces(rgb)
    if opaque.histogram()[0] >= image.width * image.height * .02:
        method, core = 'alpha', normalized(visible, image.size, .008)
    else:
        method, core = salient_bounds(rgb)
    regions = list(faces)
    if core and core not in regions:
        regions.append(core)
    return {'size': size, 'regions': regions, 'faces': faces, 'faceDetectors': list(face_detectors()), 'method': method,
            'alphaBounds': visible_bounds, 'bottomCut': method == 'alpha' and bottom_cut,
            'alphaCoverage': float(mass/weights.size), 'alphaCentroid': centroid,
            'color': representative_color(image, core)}


def analyze(path):
    path = Path(path).resolve()
    stat = path.stat()
    return _analyze(path, stat.st_mtime_ns, stat.st_size)


def automatic_crop(info, width, height):
    """Choose a cover crop that retains the detected subject, or contain it."""
    sw, sh = info['size']
    ratio = max(width / sw, height / sh)
    visible = (width / (ratio * sw), height / (ratio * sh))
    core = union(info['regions']) if info['regions'] else (0.5, 0.5, 0.5, 0.5)
    if any(core[i+2] - core[i] > visible[i] + 1e-8 for i in (0, 1)):
        return {'fit': 'contain', 'cropAlignX': 0, 'cropAlignY': 0}
    align = []
    for i, extent in enumerate(visible):
        if extent >= 1 - 1e-8:
            align.append(0)
        else:
            offset = ((core[i] + core[i+2]) / 2 - extent / 2) / (1 - extent)
            align.append(round(2 * min(1, max(0, offset)) - 1, 5))
    return {'fit': 'cover', 'cropAlignX': align[0], 'cropAlignY': align[1]}


def rotated_box(box, angle, cx, cy):
    if not angle:
        return box
    a = radians(angle)
    points = [(cx + (x-cx)*cos(a) - (y-cy)*sin(a), cy + (x-cx)*sin(a) + (y-cy)*cos(a))
              for x in (box[0], box[2]) for y in (box[1], box[3])]
    xs, ys = zip(*points)
    return min(xs), min(ys), max(xs), max(ys)


def projected_regions(e, info, regions, *, clip_to_frame=True):
    x, y, w, h = (e[k] for k in ('x', 'y', 'w', 'h'))
    sw, sh = info['size']
    style = e.get('style', {})
    fit = min if style.get('fit') == 'contain' else max
    ratio = fit(w/sw, h/sh)
    dw, dh = sw*ratio, sh*ratio
    def fraction(key):
        return (max(-1, min(1, style.get(key, 0))) + 1) / 2
    dx, dy = (w-dw)*fraction('cropAlignX'), (h-dh)*fraction('cropAlignY')
    boxes = []
    for left, top, right, bottom in regions:
        l, t, r, b = dx+left*dw, dy+top*dh, dx+right*dw, dy+bottom*dh
        if clip_to_frame:
            l, t, r, b = max(0, l), max(0, t), min(w, r), min(h, b)
        box = (x+l, y+t, x+r, y+b)
        if box[0] < box[2] and box[1] < box[3]:
            boxes.append(rotated_box(box, e.get('rotation', 0), x+w/2, y+h/2))
    return boxes


def nearest_palette(rgb, palettes):
    # Weight green and the red/blue contributions by perceived colour distance.
    def distance(hex_color):
        other = bytes.fromhex(hex_color.lstrip('#'))
        r, g, b = (a-c for a, c in zip(rgb, other))
        red = (rgb[0] + other[0]) / 510
        return (2+red)*r*r + 4*g*g + (3-red)*b*b
    def score(palette):
        roles = palette['roles']
        closest = min(distance(roles[r]) for r in ('primary', 'secondary', 'accent'))
        return .5*distance(roles['primary']) + .35*closest + .15*distance(roles['panel'])
    return min(palettes, key=score)['id']
