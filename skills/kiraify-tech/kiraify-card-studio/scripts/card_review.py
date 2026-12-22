"""Use the portable preview's composited pixels for checks that need the backdrop or ink."""
from collections import Counter
from math import sqrt

from PIL import Image, ImageChops, ImageDraw


def location_box(box, x, y):
    return (x + box[0], y + box[1], x + box[2], y + box[3])


def intersection(a, b):
    box = (max(a[0], b[0]), max(a[1], b[1]), min(a[2], b[2]), min(a[3], b[3]))
    return box if box[0] < box[2] and box[1] < box[3] else None


def ink_mask(alpha, cutoff):
    return alpha.point(lambda a: 255 if a >= cutoff else 0).convert('1', dither=Image.Dither.NONE)


def luminance(rgb):
    channels = (value / 255 for value in rgb[:3])
    linear = (v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in channels)
    return sum(v * coefficient for v, coefficient in zip(linear, (.2126, .7152, .0722)))


def qr_contrast(ink, ground):
    dark, light = sorted((luminance(ground), luminance(ink)))
    return (light+.05) / (dark+.05)


def contrast_range(backdrop, ink, color, opacity):
    # Check where glyphs actually paint. A lower percentile ignores isolated pixels.
    scale = sqrt(16_384 / (ink.width * ink.height))
    if scale < 1:
        size = tuple(max(1, round(v * scale)) for v in ink.size)
        sampled = ink.resize(size, Image.Resampling.NEAREST)
        if sampled.getbbox():
            ink = sampled
            backdrop = backdrop.resize(size, Image.Resampling.NEAREST)
    pixels = backdrop.tobytes()
    colors = Counter()
    for index, painted in enumerate(ink.convert('L').tobytes()):
        offset = index * 4
        if painted and pixels[offset + 3] >= 253:
            colors[pixels[offset:offset + 3]] += 1
    weight = opacity * color[3] / 255

    ordered = []
    for background, count in colors.items():
        foreground = [a * weight + b * (1 - weight) for a, b in zip(color[:3], background)]
        dark, light = sorted((luminance(foreground), luminance(background)))
        ordered.append(((light + .05) / (dark + .05), count))
    rank = sum(colors.values()) * .1
    for ratio, count in sorted(ordered):
        rank -= count
        if rank <= 0:
            return ratio
    return None


class SceneReview:
    def __init__(self, findings, rgba, min_contrast=4.5, outline=None):
        self.findings = findings
        self.rgba = rgba
        self.min_contrast = min_contrast
        self.outline = outline
        self.readable_layers = []
        self.guards = []

    def protect(self, owner, code, bounds, mask=None):
        self.guards.append((owner, code, bounds, mask))

    def subject_framing(self, element, info, layer, x, y, scale, bottom, protected):
        from card_subject import projected_regions

        eid = element['id']
        width, height = self.outline.size
        canvas = (0, 0, width, height)
        frame = dict(element, rotation=0)

        def runs_outside_frame(region):
            raw = projected_regions(frame, info, [region], clip_to_frame=False)[0]
            clipped = projected_regions(frame, info, [region])
            return not clipped or max(abs(a-b) for a,b in zip(raw, clipped[0])) > .6

        def crosses_outline(region):
            x0, y0, x1, y1 = [round(v*scale) for v in projected_regions(
                element, info, [region], clip_to_frame=False)[0]]
            if x0 < -1 or y0 < -1 or x1 > width+1 or y1 > height+1:
                return True
            area = intersection((x0, y0, x1, y1), canvas)
            if area is None:
                return True
            mask = self.outline.crop(area)
            return mask.histogram()[0] > max(4, mask.width*mask.height*.015)

        style = element.get('style', {})
        radius = style.get('radius', 18 if style.get('shape', 'rounded') == 'rounded' else 0)
        circle = style.get('shape') == 'circle'
        frame_width, frame_height = element['w'], element['h']

        def misses_image_mask(region):
            if not (circle or radius):
                return False
            left, top, right, bottom = projected_regions(frame, info, [region], clip_to_frame=False)[0]
            coords = [(px-element['x'], py-element['y']) for px in (left, right) for py in (top, bottom)]
            if circle:
                return any(((px-frame_width/2)/(frame_width/2))**2 +
                           ((py-frame_height/2)/(frame_height/2))**2 > 1.025 for px, py in coords)
            rc = min(radius, frame_width/2, frame_height/2)
            return any((px-min(frame_width-rc, max(rc, px)))**2 +
                       (py-min(frame_height-rc, max(rc, py)))**2 > (rc+.6)**2 for px,py in coords)

        for region in (*info['faces'], *protected):
            if runs_outside_frame(region) or crosses_outline(region) or misses_image_mask(region):
                self.findings.append({'elementId': eid, 'code': 'face_clipped'})
                break
        region = info.get('alphaBounds')
        if region and info['method'] == 'alpha':
            painted = location_box(layer.getchannel('A').point(lambda a: 255 if a >= 32 else 0).getbbox()
                                   or (0, 0, 0, 0), x, y)
            inside = intersection(canvas, painted)
            if inside is None:
                clipped = True
            else:
                alpha = layer.getchannel('A').crop(location_box(inside, -x, -y))
                hard = ink_mask(alpha, 32).convert('L')
                corners = ImageChops.multiply(ImageChops.invert(self.outline.crop(inside)), hard).histogram()[255]
                painted_count = hard.histogram()[255]
                clipped = (corners > max(3, painted_count*.002) or
                           max(abs(a-b) for a,b in zip(painted, inside)) > max(1, .6*scale))
            if clipped or runs_outside_frame(region):
                self.findings.append({'elementId': eid, 'code': 'subject_clipped'})
        if bottom and region:
            edge = projected_regions(element, info, [region])
            gap = height/scale-edge[0][3] if edge else height/scale
            if abs(gap) > max(.6, 1/scale):
                self.findings.append({'elementId': eid, 'code': 'subject_not_bottom', 'gap': round(gap, 2)})

    def check_guards(self, eid, kind, alpha, x, y):
        bounds = location_box((0, 0, alpha.width, alpha.height), x, y)
        emitted = set()
        for owner, code, box, mask in self.guards:
            if (owner, code) in emitted:
                continue
            if code == 'subject_overlap' and kind not in ('text', 'qr'):
                continue
            overlap = intersection(bounds, box)
            if overlap is None:
                continue
            painted = alpha.crop(location_box(overlap, -x, -y))
            if mask is not None:
                painted = ImageChops.multiply(painted, mask.crop(location_box(overlap, -box[0], -box[1])))
            if painted.getbbox():
                self.findings.append({'elementId': owner, 'relatedElementId': eid, 'code': code})
                emitted.add((owner, code))

    def protect_qr(self, element, backdrop, size, edge, quiet, x, y):
        eid, angle = element['id'], element.get('rotation', 0)
        outer = Image.new('L', size)
        core = Image.new('L', size)
        left, top = ((value-edge)//2 for value in size)
        side = (left, top, left+edge-1, top+edge-1)
        ImageDraw.Draw(outer).rectangle(side, fill=255)
        ImageDraw.Draw(core).rectangle((side[0]+quiet, side[1]+quiet, side[2]-quiet, side[3]-quiet), fill=255)
        style = element.get('style', {})
        if style.get('backgroundColor') == 0:
            ground = outer.rotate(-angle, expand=True, resample=Image.Resampling.NEAREST) if angle else outer
            self.check_qr_backdrop(eid, backdrop, ground, x, y, self.rgba(style.get('color'), 0xff000000))
        for code, mask in (('qr_quiet_zone_overlap', ImageChops.subtract(outer, core)), ('qr_symbol_overlap', core)):
            if angle:
                mask = mask.rotate(-angle, expand=True, resample=Image.Resampling.NEAREST)
            tight = mask.getbbox()
            self.protect(eid, code, location_box(tight, x, y), mask.crop(tight))

    def check_qr_backdrop(self, eid, backdrop, mask, x, y, ink):
        import numpy as np
        tight = mask.getbbox()
        area = location_box(tight, x, y)
        pixels = np.asarray(backdrop.crop(area))[np.asarray(mask.crop(tight)) != 0]
        low = pixels.min(axis=0)
        high = pixels.max(axis=0)
        variation = int(max(high[:3] - low[:3]))
        if low[3] < 255 or variation > 24:
            self.findings.append({'elementId': eid, 'code': 'qr_busy_background',
                                  'maxRgbVariation': variation, 'minBackdropAlpha': int(low[3])})
        darkest, lightest = luminance(low), luminance(high)
        ink_luminance = luminance(ink)
        ratio = 1 if darkest <= ink_luminance <= lightest else min(qr_contrast(ink, low), qr_contrast(ink, high))
        if ratio < 4.5:
            self.findings.append({'elementId': eid, 'code': 'qr_low_contrast', 'contrastRatio': round(ratio, 2)})

    def observe(self, element, layer, x, y, backdrop, decorative=False):
        alpha = layer.getchannel('A')
        bounds = alpha.getbbox()
        if bounds is None:
            return
        self.check_guards(element['id'], element['type'], alpha, x, y)
        on_canvas = (0, 0, backdrop.width, backdrop.height)
        full = location_box(bounds, x, y)
        box = intersection(full, on_canvas)
        eid = element['id']
        readable = element['type'] in ('text', 'qr') and not decorative
        if readable and box != full:
            self.findings.append({'elementId': eid, 'code': 'content_outside_canvas'})
        if box is None or (not readable and not self.readable_layers):
            return
        alpha = alpha.crop(location_box(box, -x, -y))
        mask = ink_mask(alpha, 128)
        if readable and self.outline is not None and box == full:
            outside = ImageChops.invert(self.outline.crop(box))
            if ImageChops.multiply(outside, mask.convert('L')).getbbox():
                self.findings.append({'elementId': eid, 'code': 'content_outside_canvas', 'edge': 'rounded_corner'})
        for under in self.readable_layers:
            under_box = under['box']
            shared = intersection(box, under_box)
            if shared is None or under['reported']:
                continue
            xy = location_box(shared, -under_box[0], -under_box[1])
            paint = alpha.crop(location_box(shared, -box[0], -box[1]))
            cumulative = ImageChops.screen(under['overlay'].crop(xy), paint)
            under['overlay'].paste(cumulative, xy[:2])
            interfering = ink_mask(under['overlay'], 64)
            covered = ImageChops.logical_and(interfering, under['mask']).histogram()[255] / under['area']
            if covered >= .05:
                under['reported'] = True
                self.findings.append({'elementId': under['id'], 'relatedElementId': eid, 'code': 'content_overlap',
                                      'coveredFraction': round(covered, 3)})
        if not readable:
            return
        if not mask.getbbox():
            mask = ink_mask(alpha, max(1, round(alpha.getextrema()[1] * .75)))
        area = mask.histogram()[255]
        if not area:
            return
        self.readable_layers.append({'id': eid, 'box': box, 'mask': mask, 'area': area,
                                     'overlay': Image.new('L', mask.size), 'reported': False})
        style = element.get('style', {})
        if element['type'] != 'text' or style.get('strokeWidth'):
            return
        color = self.rgba(style.get('color'), 0xff000000)
        ratio = contrast_range(backdrop.crop(box), mask, color, element.get('opacity', 1))
        if ratio is not None and ratio < self.min_contrast:
            self.findings.append({'elementId': eid, 'code': 'low_contrast',
                                  'contrastRatio': round(ratio, 2), 'targetRatio': self.min_contrast})
