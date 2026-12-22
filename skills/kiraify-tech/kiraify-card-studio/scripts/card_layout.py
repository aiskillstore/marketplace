"""Resolve editable layers against subjects, QR keep-out areas and group alignment."""
from copy import deepcopy
from math import ceil, isfinite

from card_subject import analyze, projected_regions, rotated_box, union
from card_text import TEXT_LAYOUT_SCALE, horizontal_layout, metrics_for


def checked_regions(regions):
    if not isinstance(regions, list):
        raise ValueError('Protected regions must be an array of normalized [left,top,right,bottom] boxes')
    for box in regions:
        if (not isinstance(box, list) or len(box) != 4 or
                not all(type(v) in (int, float) and isfinite(v) and 0 <= v <= 1 for v in box) or
                box[0] >= box[2] or box[1] >= box[3]):
            raise ValueError('Invalid normalized subject region')
    return regions


def visible(e, profile):
    from card_studio import resolve
    if e.get('opacity', 1) == 0:
        return False
    if e['type'] in ('qr', 'text') or e.get('hideWhenEmpty'):
        value = resolve(e, profile)
        return value is not None and bool(str(value).strip())
    return True


def subject_zones(scene, profile, base, rules, *, faces_only=False):
    from card_studio import asset_path, resolve
    overrides = rules.get('regions', {})
    sources = [(e, resolve(e, profile)) for e in scene['elements'] if e['type'] == 'image' and visible(e, profile)]
    if scene.get('backgroundImageUrl'):
        sources.append(({'id': '$background', 'x': 0, 'y': 0, 'w': scene['canvasWidth'], 'h': scene['canvasHeight'],
                         'style': {'fit': 'contain' if scene.get('containBackground') else 'cover'}}, scene['backgroundImageUrl']))
    if not isinstance(overrides, dict) or set(overrides) - {e['id'] for e, _ in sources}:
        raise ValueError('Region overrides must name an existing image layer or $background')
    zones = {}
    for e, value in sources:
        if not value:
            continue
        info = analyze(asset_path(value, base, profile))
        regions = checked_regions(overrides[e['id']]) if e['id'] in overrides else info['faces' if faces_only else 'regions']
        zones[e['id']] = projected_regions(e, info, regions)
    return zones


def bounds(e):
    x, y, w, h = (e[k] for k in ('x', 'y', 'w', 'h'))
    return rotated_box((x, y, x+w, y+h), e.get('rotation', 0), x+w/2, y+h/2)


def alignment_anchor(e, mode):
    box = bounds(e)
    if mode == 'baseline':
        style = e.get('style', {})
        if e['type'] != 'text' or e.get('rotation') or style.get('writingMode') == 'vertical':
            raise ValueError('Baseline alignment requires unrotated horizontal text')
        return e['y'] + metrics_for(style, TEXT_LAYOUT_SCALE).baseline / TEXT_LAYOUT_SCALE
    if mode == 'left':
        return box[0]
    axis = int(mode == 'center-y')
    return (box[axis] + box[axis+2])/2


def alignment_findings(layers, operations):
    index = {e['id']: e for e in layers}
    findings = []
    for op in operations:
        ids, mode = op['ids'], op['mode']
        if len(ids) < 2 or len(set(ids)) != len(ids) or set(ids) - index.keys():
            raise ValueError('Alignment requires at least two distinct existing layer IDs')
        selected = [index[eid] for eid in ids]
        if mode in ('space-x', 'space-y'):
            axis = int(mode == 'space-y')
            boxes = sorted((bounds(e) for e in selected), key=lambda box: box[axis])
            values = [right[axis]-left[axis+2] for left, right in zip(boxes, boxes[1:])]
        elif mode in ('left', 'center-x', 'center-y', 'baseline'):
            values = [alignment_anchor(e, mode) for e in selected]
        else:
            raise ValueError(f'Unknown alignment mode: {mode}')
        if max(values) - min(values) > .25:
            findings.append({'code': 'alignment_drift', 'mode': mode, 'elementIds': op['ids'],
                             'deviation': round(max(values)-min(values), 2)})
    return findings


def overlaps(a, b, gap=0):
    return a[0] < b[2]+gap and b[0] < a[2]+gap and a[1] < b[3]+gap and b[1] < a[3]+gap


def align_layers(layers, operations):
    index = {e['id']: e for e in layers}
    linked = []
    for op in operations:
        ids, mode = op['ids'], op['mode']
        if len(ids) < 2 or len(set(ids)) != len(ids) or set(ids) - index.keys():
            raise ValueError('Alignment requires at least two distinct existing layer IDs')
        selected = [index[i] for i in ids]
        if mode in ('space-x', 'space-y'):
            axis = int(mode == 'space-y')
            key = ('x', 'y')[axis]
            selected.sort(key=lambda e: bounds(e)[axis])
            boxes = [bounds(e) for e in selected]
            span = boxes[-1][axis+2] - boxes[0][axis]
            gap = (span - sum(b[axis+2]-b[axis] for b in boxes)) / (len(boxes)-1)
            if gap < 0:
                raise ValueError('Distribution endpoints are too close for non-overlapping layers')
            at = boxes[0][axis]
            for e, box in zip(selected, boxes):
                e[key] += at - box[axis]
                at += box[axis+2]-box[axis] + gap
        elif mode in ('left', 'center-x', 'center-y', 'baseline'):
            axis = int(mode in ('center-y', 'baseline'))
            at = alignment_anchor(selected[0], mode)
            for e in selected:
                e[('x', 'y')[axis]] += at - alignment_anchor(e, mode)
        else:
            raise ValueError(f'Unknown alignment mode: {mode}')
        members = set(ids)
        for existing in linked[:]:
            if members & existing:
                members.update(existing)
                linked.remove(existing)
        linked.append(members)
    return linked


def find_translation(boxes, obstacles, area, gap):
    group = union(boxes)
    lo_x, hi_x = area[0]-group[0], area[2]-group[2]
    lo_y, hi_y = area[1]-group[1], area[3]-group[3]
    if hi_x < lo_x or hi_y < lo_y:
        return None
    xs = {min(hi_x, max(lo_x, 0)), lo_x, hi_x}
    ys = {min(hi_y, max(lo_y, 0)), lo_y, hi_y}
    for b in boxes:
        for o in obstacles:
            xs.update((o[0]-gap-b[2], o[2]+gap-b[0]))
            ys.update((o[1]-gap-b[3], o[3]+gap-b[1]))
    xs = sorted((x for x in xs if lo_x <= x <= hi_x), key=lambda x: (abs(x), x))
    ys = sorted((y for y in ys if lo_y <= y <= hi_y), key=lambda y: (abs(y), y))
    best = None
    cost = float('inf')
    for dx in xs:
        if dx*dx > cost:
            break
        for dy in ys:
            distance = dx*dx + dy*dy
            if distance >= cost:
                break
            if not any(overlaps((l+dx, t+dy, r+dx, b+dy), o, gap-1e-7)
                       for l,t,r,b in boxes for o in obstacles):
                cost, best = distance, (dx, dy)
                if distance == 0:
                    return best
    return best


def refit_text(e, value, obstacles, area, gap):
    style = e.get('style', {})
    if e.get('rotation') or style.get('writingMode') == 'vertical':
        return None
    # Use edges of actual obstacles to enumerate usable column widths.
    lefts = {area[0], *(o[2]+gap for o in obstacles)}
    rights = {area[2], *(o[0]-gap for o in obstacles)}
    available = area[2] - area[0]
    widths = {r-l for l in lefts for r in rights if 0 < r-l <= available}
    widths.add(min(available, e['w']))
    widths = sorted((v for v in widths if v > 0), key=lambda v: (abs(v-e['w']), -v))
    preferred = style.get('fontSize', 14)
    for step in range(max(0, ceil(preferred-10))+1):
        size = max(min(preferred, 10), preferred-step)
        new_style = {**style, 'fontSize': size}
        metrics = metrics_for(new_style, TEXT_LAYOUT_SCALE)
        for width in widths:
            lines = metrics.wrap(str(value), width*TEXT_LAYOUT_SCALE)
            if len(lines) > max(4, style.get('maxLines', 1)) or any(metrics.width(s) > width*TEXT_LAYOUT_SCALE for s in lines):
                continue
            height = ceil(metrics.required_height(lines)/TEXT_LAYOUT_SCALE + 3)
            box = (e['x'], e['y'], e['x']+width, e['y']+height)
            shift = find_translation([box], obstacles, area, gap)
            if shift is not None:
                e.update(w=width, h=height, style={**new_style, 'maxLines': max(len(lines), style.get('maxLines', 1))})
                return shift
    return None


def prepare_qr(e, value, canvas_width, target=None, extra=0):
    from card_qr import compact_edge, qr_matrix, quiet_padding
    from card_review import qr_contrast
    from card_studio import rgba
    style = e.setdefault('style', {})
    radius = style.get('radius', 6)
    unplated = style.get('backgroundColor') == 0
    effective_radius = 0 if unplated else radius
    minimum = compact_edge(len(qr_matrix(value)), effective_radius, canvas_width)
    if target == 'compact':
        target = minimum
    if target is not None and (type(target) not in (int, float) or not isfinite(target) or target <= 0):
        raise ValueError('qrSize must be compact or a positive number in canvas units')
    for pos, dim in (('x', 'w'), ('y', 'h')):
        side = max(minimum, e[dim] if target is None else target) + extra
        e[pos] -= (side-e[dim])/2
        e[dim] = side
    edge = min(e['w'], e['h'])
    ground = style.get('backgroundColor')
    if not unplated:
        ground = 0xffffffff if ground is None else 0xff000000 | (ground & 0xffffff)
    ink = 0xff000000 | ((style.get('color') or 0) & 0xffffff)
    if not unplated and qr_contrast(rgba(ink), rgba(ground)) < 4.5:
        ink = max((0xff000000, 0xffffffff), key=lambda c: qr_contrast(rgba(c), rgba(ground)))
    style.update(fitQuietZone=True, padding=quiet_padding(edge, effective_radius), radius=radius,
                 color=ink, backgroundColor=ground)
    e['opacity'] = 1


def arrange_scene(scene, profile, base, rules, qr_growth=None):
    from card_studio import resolve
    if set(rules) - {'groups', 'regions', 'gap', 'margin', 'qrSize', 'qrPlate', 'decorativeText',
                     'protectFaces', 'bodyTextMinContrast', 'reviewSubjects', 'bottomSubjects', 'alignments'}:
        raise ValueError('Unknown face layout rule')
    gap, margin = rules.get('gap', 2), rules.get('margin', 2)
    if not all(type(v) in (float, int) and isfinite(v) and v >= 0 for v in (gap, margin)):
        raise ValueError('gap and margin must be finite, non-negative numbers')
    w, h = scene['canvasWidth'], scene['canvasHeight']
    layers = sorted(scene['elements'], key=lambda e: e.get('zIndex', 0))
    before = {e['id']: deepcopy(e) for e in layers}
    for e in layers:
        if e['type'] == 'qr' and visible(e, profile):
            prepare_qr(e, resolve(e, profile), w, rules.get('qrSize'), (qr_growth or {}).get(e['id'], 0))
    # Explicit operations may reset the automatic column baseline. Verify the
    # resulting alignment after translating groups around protected areas.
    alignments = rules.get('groups', [])
    linked = align_layers(layers, alignments)
    from card_studio import asset_path
    bottom_ids = set(rules.get('bottomSubjects', ()))
    for e in layers:
        if e['id'] in bottom_ids and e['type'] == 'image' and visible(e, profile) and not e.get('rotation'):
            info = analyze(asset_path(resolve(e, profile), base, profile))
            region = info.get('alphaBounds')
            if region:
                painted = projected_regions(e, info, [region])
                if painted:
                    e['y'] += h - painted[0][3]
    zones = subject_zones(scene, profile, base, rules)
    active = [e for e in layers if visible(e, profile)]
    indices = {e['id']: i for i, e in enumerate(active)}
    # Images retain their authored crop. An aligned group containing one stays
    # anchored after alignment so its projected subject and its layers agree.
    anchored = {e['id'] for e in active if e['type'] == 'image'}
    decorative = {e['id'] for e in active if e['id'] in rules.get('decorativeText', ())
                  and e['type'] == 'text' and not e.get('binding')}
    for group in linked:
        if group & anchored:
            anchored.update(group)
    def priority(e):
        return (0 if e['type'] == 'qr' else 1 if e['type'] == 'text' else 2)
    reserved = [(e, bounds(e)) for e in active if e['id'] in anchored and e['type'] in ('qr', 'text')
                and e['id'] not in decorative]
    done = set(anchored)
    conflicts = []
    for e in sorted(active, key=priority):
        if e['id'] in done or e['id'] in decorative:
            continue
        ids = next((g for g in linked if e['id'] in g), {e['id']})
        group = [item for item in active if item['id'] in ids]
        done.update(ids)
        content = [item for item in group if item['type'] in ('qr', 'text') and item['id'] not in decorative]
        obstacles = [box for owner, box in reserved if content or
                     (owner['type'] == 'qr' and any(indices[i['id']] > indices[owner['id']] for i in group))]
        if content:
            obstacles.extend(box for boxes in zones.values() for box in boxes)
            # A later image may hide the text even outside the subject itself.
            obstacles.extend(bounds(img) for img in active if img['type'] == 'image' and
                             any(indices[img['id']] > indices[c['id']] for c in content))
        boxes = [bounds(item) for item in group]
        has_qr = any(item['type'] == 'qr' for item in group)
        if not content and not any(overlaps(b, o) for b in boxes for o in obstacles):
            continue  # Preserve decorative bleed.
        if not content:
            obstacles.extend(box for owner, box in reserved if owner['type'] == 'text')
        edge = margin
        if has_qr:
            edge = max(edge, max(w,h)*3.18/85.60, scene.get('borderWidth', 0))
        area = (edge, edge, w-edge, h-edge)
        shift = None
        if has_qr:
            # First try to retain every existing caption and foreground mark.
            other = [bounds(item) for item in active if item['id'] not in ids and
                     (item['type'] in ('text', 'qr') or indices[item['id']] > indices[e['id']])]
            shift = find_translation(boxes, obstacles + other, area, gap)
        if shift is None:
            shift = find_translation(boxes, obstacles, area, gap)
        if len(group) == 1 and e['type'] == 'text' and e.get('style', {}).get('writingMode') != 'vertical':
            value = str(resolve(e, profile))
            size = tuple(round(e[k]*TEXT_LAYOUT_SCALE) for k in ('w', 'h'))
            _, lines, shown, widest, _ = horizontal_layout(value, e.get('style', {}), TEXT_LAYOUT_SCALE, size)
            if shift is None or len(lines) > len(shown) or widest > size[0]:
                shift = refit_text(e, value, obstacles, area, gap)
        if shift is None:
            if not content and len(group) == 1:
                # A full-size overlay has nowhere to move. Bring the affected
                # QR tile to the front, then audit the resulting paint order.
                for owner, box in reserved:
                    if owner['type'] == 'qr' and overlaps(boxes[0], box):
                        owner['zIndex'] = max(item.get('zIndex', 0) for item in layers)+1
                continue
            conflicts.append({'code': 'no_clear_space', 'elementIds': sorted(ids),
                              'groupBounds': union(boxes), 'usableBounds': area, 'obstacles': obstacles})
            continue
        dx, dy = shift
        for item in group:
            item['x'] += dx
            item['y'] += dy
            if item['type'] in ('text', 'qr'):
                reserved.append((item, bounds(item)))
    if not alignments:
        index = {e['id']: e for e in active}
        for op in rules.get('alignments', []):
            columns = op.get('stacks')
            if not columns or any(column[0] not in index for column in columns):
                continue
            baseline = alignment_anchor(index[columns[0][0]], 'baseline')
            for column in columns[1:]:
                delta = baseline-alignment_anchor(index[column[0]], 'baseline')
                for eid in column:
                    if eid in index:
                        index[eid]['y'] += delta
    conflicts.extend(alignment_findings(layers, alignments))
    return {'changed': [e['id'] for e in layers if before[e['id']] != e],
            'protectedSubjects': zones, 'findings': conflicts}


FATAL_FINDINGS = {'no_clear_space', 'subject_overlap', 'face_occlusion', 'qr_quiet_zone_overlap', 'qr_symbol_overlap',
                  'content_overlap', 'content_outside_canvas', 'qr_transparent_background',
                  'qr_low_contrast', 'qr_busy_background', 'text_overflow', 'text_too_wide',
                  'vertical_text_clipped', 'qr_scan_failed', 'face_clipped', 'subject_clipped',
                  'subject_not_bottom', 'alignment_drift'}


def arrange_face(source, profile, base, options):
    from card_qr import mobile_scan_failures
    from card_studio import render_scene, resolve
    from PIL import Image
    growth = {}
    failed = set()
    scale = 340 / source['canvasWidth']
    for increment in (0, 2, 4, 7, 10, 14, 20, 26, 32):
        scene = deepcopy(source)
        for eid in failed:
            growth[eid] = increment/scale
        report = arrange_scene(scene, profile, base, options, growth)
        if report['findings']:
            break
        findings = report['findings']
        full = render_scene(scene, profile, base, 1360, [], findings, options)
        expected = [(e['id'], str(resolve(e, profile)), bounds(e)) for e in scene['elements']
                    if e['type'] == 'qr' and visible(e, profile)]
        if not expected or any(f['code'] in FATAL_FINDINGS for f in findings):
            break
        mobile = render_scene(scene, profile, base, 340, [])
        thumbnail = full.resize(mobile.size, Image.Resampling.LANCZOS)
        failed = mobile_scan_failures((mobile, thumbnail), expected, scale)
        report['qrScan'] = {'width': 340, 'status': 'unavailable' if failed is None else
                            ('failed' if failed else 'passed'), 'extraCanvasUnits': dict(growth)}
        if not failed:
            break
    else:
        report['findings'].extend({'code': 'qr_scan_failed', 'elementId': eid} for eid in sorted(failed))
    return scene, report


def with_qr_plate(scene, enabled):
    from card_review import qr_contrast
    from card_studio import rgba
    scene = deepcopy(scene)
    for element in scene['elements']:
        if element['type'] == 'qr':
            style = element.setdefault('style', {})
            if not enabled:
                style['backgroundColor'] = 0
            elif style.get('backgroundColor') == 0:
                ink = rgba(style.get('color'), 0xff000000)
                style['backgroundColor'] = max((0xffffffff, 0xff000000),
                                               key=lambda c: qr_contrast(ink, rgba(c)))
    return scene


def arrange_design(data, profile, base, rules=None, sides=('front', 'back')):
    from card_studio import validate
    rules = rules or {}
    if not isinstance(rules, dict) or set(rules) - {'front', 'back'}:
        raise ValueError('Layout rules must be keyed by front/back')
    validation = validate(data)
    if not validation['ok'] or 'front' not in data or 'back' not in data:
        raise ValueError('arrange expects one valid, unwrapped card design')
    result = deepcopy(data)
    reports = {}
    for side in sides:
        options = rules.get(side, {})
        mode = options.get('qrPlate')
        if mode not in (None, 'auto', 'on', 'off'):
            raise ValueError('qrPlate must be auto, on or off')
        source = data[side]
        has_qr = any(e['type'] == 'qr' and visible(e, profile) for e in source['elements'])
        fallback_reason = []
        if mode == 'auto' and has_qr:
            trial, report = arrange_face(with_qr_plate(source, False), profile, base, options)
            if report.get('qrScan', {}).get('status') == 'passed':
                result[side], reports[side] = trial, {**report, 'qrPlate': 'off'}
                continue
            fallback_reason = [f['code'] for f in report['findings']] or ['scan_unavailable']
            source = with_qr_plate(source, True)
        elif mode in ('on', 'off') and has_qr:
            source = with_qr_plate(source, mode == 'on')
        result[side], reports[side] = arrange_face(source, profile, base, options)
        if mode and has_qr:
            reports[side]['qrPlate'] = 'on' if mode == 'auto' else mode
        if fallback_reason:
            reports[side]['qrPlateFallback'] = fallback_reason
    ok = not any(f['code'] in FATAL_FINDINGS for r in reports.values() for f in r['findings'])
    return result, {'ok': ok, 'faces': reports}
