"""Enumerate measurable scene layouts and reject incomplete or obstructed faces."""
from functools import lru_cache
from math import ceil

from card_layout import bounds, overlaps, prepare_qr
from card_qr import mobile_scan_failures
from card_studio import render_scene, resolve
from card_subject import projected_regions, union
from card_templates import element
from card_text import TEXT_LAYOUT_SCALE, clusters, missing_glyphs
from design_ir import compile_scene, group, node, scene_rules
from grammar_primitives import covered_family, font_metrics, in_frame, primitive_group
from PIL import Image


class NoFit(ValueError):
    """An otherwise valid request cannot fit this candidate."""


@lru_cache(maxsize=1536)
def measure(value, family, weight, size, tracking, width):
    metrics = font_metrics(family, weight, size, tracking)
    lines = metrics.wrap(value, round(width * TEXT_LAYOUT_SCALE))
    height = ceil(metrics.required_height(lines) / TEXT_LAYOUT_SCALE) + 1
    return len(lines), height, max(map(metrics.width, lines), default=0) / TEXT_LAYOUT_SCALE


def text_stack(side, fields, frame, align, stack, theme):
    if not fields:
        return [], 1
    x, y, w, h = frame
    if min(w, h) <= 1:
        raise NoFit('no text area')
    visual = theme.get('visual', {})
    preferred_name = theme['size']*visual.get('emphasis', 1)
    for factor in (1, .88, .76, .65):
        rows = []
        for key, value in fields:
            heading = key == 'name'
            family = covered_family(value, theme['heading' if heading else 'body'])
            preferred = preferred_name if heading else 12 if key in ('title', 'character') else 11
            size = max(14 if heading else 9, round(preferred*factor))
            weight = theme['weight'] if heading else 500 if key == 'character' else 400
            tracking = theme['tracking'] if heading else 0
            n, height, widest = measure(value, family, weight, size, tracking, w)
            if heading and n > 1 and '\n' not in value and len(list(clusters(value))) <= 8:
                # Try a compact single line before wrapping a short name into
                # two rows, which often leaves one orphaned CJK glyph.
                for smaller in range(size-1, max(13, round(size*.68))-1, -1):
                    lines, compact_height, compact_width = measure(value, family, weight, smaller, tracking, w)
                    if lines == 1 and compact_width <= w:
                        size, n, height, widest = smaller, lines, compact_height, compact_width
                        break
            if widest > w or height > h:
                break
            style = {'fontFamily': family, 'fontWeight': weight, 'fontSize': size, 'letterSpacing': tracking,
                     'height': 1.18, 'align': align, 'maxLines': n,
                     'color': theme['bodyInk' if heading else 'detailInk'][side]}
            rows.append((key, value, height, style, widest))
        if len(rows) != len(fields):
            continue
        gap = max(2, round(visual.get('gap', 5)*factor))
        gaps = [gap+2 if row[0] == 'name' else gap for row in rows[:-1]]
        total = sum(row[2] for row in rows) + sum(gaps)
        if total <= h:
            break
    else:
        raise NoFit('text exceeds frame: ' + ', '.join(k for k, _ in fields))
    y += (h-total)*stack
    nodes = []
    for i, (key, value, height, style, widest) in enumerate(rows):
        eid = f'{side}_{key}'
        absent = missing_glyphs(value, style['fontFamily'])
        if absent:
            raise NoFit(f'{key}: missing glyphs {"".join(absent)}')
        data = {'fallback': value} if key == 'character' else {'binding': key, 'hideWhenEmpty': True}
        layer = element(eid, 'text', (x, y, w, height), style, **data)
        item = node(eid, 'information', 'information.grid', layer)
        ink_x = x+(w-widest)*{'left': 0, 'center': .5, 'right': 1}[align]
        item['inkBox'] = [ink_x, y, widest, height]
        nodes.append(item)
        y += height+(gaps[i] if i < len(gaps) else 0)
    sizes = [row[3]['fontSize']/preferred_name for row in rows if row[0] == 'name']
    return nodes, min([factor, *sizes])


def picture(side, art, frame, scale, align, bottom=False, height_align=1):
    x, y, w, h = frame
    iw, ih = art['analysis']['size']
    zoom = min(w/iw, h/ih)*scale
    pw, ph = iw*zoom, ih*zoom
    x += (w-pw)*align
    y += (h-ph)*(1 if bottom else height_align)
    eid = f"{side}_{art['role']}"
    layer = element(eid, 'image', (x, y, pw, ph), {'shape': 'rect', 'fit': 'contain',
                    'cropAlignY': 1, 'transparentBackground': True}, **art['source'])
    item = node(eid, 'subject', 'canvas.bottom' if bottom else 'art.bottom', layer)
    item['protectedRegions'] = projected_regions(layer, art['analysis'], art['analysis']['regions'])
    item['faceRegions'] = projected_regions(layer, art['analysis'], art['analysis']['faces'])
    cx, cy = art['analysis'].get('alphaCentroid', (.5, .5))
    item['visualMass'] = pw*ph*art['analysis'].get('alphaCoverage', 1)
    item['visualCenter'] = [x+pw*cx, y+ph*cy]
    return item


class GrammarSolver:
    def __init__(self, grammar, modules, primitives, theme, profile, art, canvas, base, word, marks, subject_anchor):
        self.grammar, self.modules, self.primitives = grammar, modules, primitives
        self.theme, self.profile, self.art = theme, profile, art
        self.canvas, self.base, self.word, self.marks = canvas, base, word, marks
        self.subject_anchor = subject_anchor
        self.visual = theme.get('visual', {})
        self.margin = min(canvas)*grammar['constraints']['safeMargin']
        self.gap = min(canvas)*grammar['constraints']['gap']
        self.audit = {'front': [], 'back': []}

    def scene(self, side, art_box, subjects, info, qr=None, label_ground=False):
        material = self.modules['material'][self.grammar['material']]
        params = self.grammar['decoration'].get('parameters', {})
        canvas = (0, 0, *self.canvas)
        frames = {'canvas': canvas, 'art': art_box, 'subject': art_box}
        if subjects:
            x, y, r, b = union([(x, y, x+w, y+h) for x,y,w,h in (n['box'] for n in subjects)])
            pad = self.margin*.8
            left, top = max(0, x-pad), max(0, y-pad)
            frames['subject'] = (left, top, min(canvas[2], r+pad)-left, min(canvas[3], b+pad)-top)
        if side == 'front':
            marks = self.visual.get('frontMarks', {})
            entries = [(mark, marks.get(mark, {})) for mark in [material, *self.marks]]
        else:
            marks = self.visual.get('backMarks', [])
            entries = [(material, {'box': [0, 0, 1, 1]})]
            motif_recipe = next((recipe for recipe in marks if recipe['id'] == self.marks[0]), {})
            entries.append((self.marks[0], motif_recipe))
            entries.extend((recipe['id'], recipe) for recipe in marks
                           if recipe['id'] not in (self.marks[0], material))
        branches = []
        ink_boxes = [(x, y, x+w, y+h) for x,y,w,h in (n['inkBox'] for n in info)]
        for i, (mark, placement) in enumerate(entries):
            anchor = placement.get('frame', 'art')
            box = in_frame(frames[anchor], placement.get('box', (0, 0, 1, 1)))
            priority = 2.5 if side == 'front' and mark == 'spotlight_ring' else i+2
            branch = primitive_group(side, mark, box, priority, self.primitives, self.theme, self.word,
                                     anchor, params.get(mark))
            if mark in self.visual.get('quietMarks', ()):
                branch['children'] = [item for item in branch['children'] if not any(
                    overlaps(bounds(dict(zip(('x','y','w','h'), item['box']), **item['paint'])), ink, 2)
                    for ink in ink_boxes)]
            branches.append(branch)
        branches.append(group('subjects', 20, subjects))
        if label_ground:
            x, y, w, _ = info[0]['box']
            bottom = info[-1]['box'][1]+info[-1]['box'][3]
            pad = self.gap*.28
            plate = element('front_label_ground', 'shape', (x-pad, y-pad, w+2*pad, bottom-y+2*pad),
                            {'color': self.theme['colors']['background'], 'radius': 0})
            branches.append(group('label_ground', 25, [node(plate['id'], 'decoration', 'information.grid', plate)]))
        branches.append(group('information', 30, info))
        if qr:
            branches.append(group('scan', 40, [node(qr['id'], 'qr', 'canvas.bottomRight', qr)]))
        return {'canvas': self.canvas, 'backgroundColor': self.theme['colors']['background' if side == 'front' else 'reverse'],
                'groups': branches}

    def front_metrics(self, subjects, info, legibility):
        w, h = self.canvas
        area = w*h
        focus = self.visual.get('focus', (.5, .5))
        if w < h:
            focus = (.5+(focus[0]-.5)*.55, max(.54, focus[1]))
        weights = [(n['visualMass'], n['visualCenter']) for n in subjects]
        for n in info:
            x, y, width, height = n['inkBox']
            weights.append((width*height*.42, (x+width*.5, y+height*.5)))
        total = sum(mass for mass, _ in weights)
        cx = sum(mass*center[0] for mass,center in weights)/(total*w) if total else .5
        cy = sum(mass*center[1] for mass,center in weights)/(total*h) if total else .5
        faces = [b for n in subjects for b in n['faceRegions']]
        if faces:
            cx = .63*cx+.37*sum((b[0]+b[2])*.5 for b in faces)/(len(faces)*w)
            cy = .63*cy+.37*sum((b[1]+b[3])*.5 for b in faces)/(len(faces)*h)
        coverage = sum(n['visualMass'] for n in subjects)/area
        text_coverage = sum(n['inkBox'][2]*n['inkBox'][3] for n in info)/area
        reserve = 1-coverage-text_coverage
        target = self.visual.get('coverage', .25)
        presence = max(0, 1-abs(coverage-target)/target) if subjects else 1
        balance = 1-min(1, abs(cx-focus[0])+abs(cy-focus[1]))
        breathing_room = max(0, 1-abs(reserve-self.visual.get('reserve', .70))*1.8)
        config = self.grammar['hierarchy']
        score = (config['subject']*presence + config['readability']*legibility + config['balance']*balance
                 + .11*breathing_room)
        metrics = {'subjectCoverage': round(coverage, 3), 'informationCoverage': round(text_coverage, 3),
                   'centerOfInterest': [round(cx, 3), round(cy, 3)], 'styleFocus': list(focus),
                   'readingRoom': round(reserve, 3), 'textFit': round(legibility, 3)}
        return metrics, score

    def front(self, strategy, adjustment, scale, plate=False):
        w, h = self.canvas
        m, gap = self.margin, self.gap
        comp = self.modules['compositions'][strategy]
        subjects = [v for k, v in self.art.items() if k in ('hero', 'partner')]
        if len(subjects) != comp.get('subjects', 1) and (subjects or comp.get('subjects') == 2):
            raise NoFit('composition requires a different number of subjects')
        bottom = self.subject_anchor == 'bottom' and bool(subjects) or (
            self.subject_anchor == 'auto' and any(item['bottomCut'] for item in subjects))
        # Snap the visual divide to the shared twelve-column grid. Try more
        # room for copy when measured text or the silhouette requires it.
        share = max(.26, min(.85, comp['share']+adjustment))
        if subjects and comp['axis'] == 'x':
            iw, ih = subjects[0]['analysis']['size']
            share = min(share, max(.33, (h*iw/ih+2*gap)/w))
        share = round(share*24)/24
        if comp['axis'] == 'x':
            aw = w*share
            right = comp['align'] == 'right'
            art = (w-aw if right else 0, 0, aw, h)
            info = (m if right else aw+gap, m, w-aw-m-gap, h-2*m)
            if bottom and w < h:
                iw, ih = subjects[0]['analysis']['size']
                if (aw-m*1.2)*ih/iw*scale < h*.30:
                    # A narrow vertical column fits a tall figure. Give a
                    # wide waist crop the width of the lower card instead.
                    art_height = h*max(.52, min(.66, share+.12))
                    aw = w*.90
                    art = (w-aw if right else 0, h-art_height, aw, art_height)
                    info = (m, m, w-2*m, h-art_height-m-gap)
        else:
            ah = h*share
            art_at_bottom = bottom or strategy in ('center_stage', 'paired_columns')
            art = (0, h-ah if art_at_bottom else 0, w, ah)
            info = (m, m if art_at_bottom else ah+gap, w-2*m, h-ah-m-gap)
        inset = min(w,h)*comp.get('inset', 0)
        ax, ay, aw, ah = art
        art = (ax+inset, ay+inset, aw-2*inset, ah-2*inset)
        # Keep soft side clearance for the rounded corners. A waist cut can
        # still meet the actual card edge even in a visually inset treatment.
        subject_frame = (art[0]+m*.6, art[1], art[2]-m*1.2, h-art[1]) if bottom else art
        slots = [subject_frame]
        if len(subjects) == 2:
            slots = [in_frame(subject_frame, rect) for rect in
                     ((0, .10 if strategy == 'paired_stage' else 0, .49, .90 if strategy == 'paired_stage' else 1),
                      (.51, 0, .49, 1))]
        align = {'left': .30, 'right': .70, 'center': .5}[comp['align']]
        pictures = [picture('front', item, box, scale, align, bottom, self.visual.get('subjectY', 1))
                    for item, box in zip(subjects, slots)]
        side_label = strategy == 'center_stage' and len(subjects) == 1 and w >= h
        if side_label:
            # Let the lettering span the entire card. Locate the small signature
            # beside the projected subject, including asymmetrical transparent art.
            art = (0, 0, w, h)
            slot = in_frame(art, (.15+adjustment, 0, .75, 1))
            hero = picture('front', subjects[0], slot, scale, .5, bottom)
            pictures = [hero]
            px, _, pw, _ = hero['box']
            # Opaque artwork paints even where a face detector sees no subject.
            regions = hero['protectedRegions'] if subjects[0]['analysis']['method'] == 'alpha' else []
            left = min((b[0] for b in regions), default=px)
            right = max((b[2] for b in regions), default=px+pw)
            edges = [(m, left-gap-m), (right+gap, w-m-right-gap)]
            start, available = max(edges, key=lambda pair: pair[1])
            y = h*self.visual.get('signatureY', .55)
            info = (start, y, available, h-y-m)
        values = dict(self.profile, character=self.word if self.word != self.profile['name'] else None)
        fields = [(k, values[k]) for k in self.grammar['content']['frontFields'] if (values.get(k) or '').strip()]
        center_text = comp['align'] == 'center' and not side_label
        info_nodes, legibility = text_stack('front', fields, info, 'center' if center_text else 'left',
                                            self.visual.get('textPosition', .85 if side_label else .5), self.theme)
        metrics, score = self.front_metrics(pictures, info_nodes, legibility)
        scene = self.scene('front', art, pictures, info_nodes, label_ground=side_label and plate)
        scene['compositionReview'] = metrics
        return scene, score

    def back(self, layout, fields, qr_binding, qr_extra, band, plate):
        w, h = self.canvas
        m, gap = self.margin, self.gap
        header = (0, 0, w, h*band)
        art = []
        if 'reverse' in self.art:
            frame = in_frame(header, (.66, 0, .30, 1))
            art.append(picture('back', self.art['reverse'], frame, 1, .5))
        x, y, bw, bh = m, header[3]+gap, w-2*m, h-header[3]-gap-m
        qr = None
        if qr_binding:
            qr = element('back_qr', 'qr', (0,0,1,1), {'color': 0xff000000 if plate else self.theme['bodyInk']['back'],
                         'backgroundColor': 0xffffffff if plate else 0,
                         'radius': 0}, binding=qr_binding, hideWhenEmpty=True)
            prepare_qr(qr, self.profile[qr_binding], w, 'compact', extra=qr_extra*w/340)
            edge = qr['w']
            if edge > min(bw,bh):
                raise NoFit('QR does not fit the content area')
            qr.update(x=w-m-edge, y=h-m-edge)
            if w >= h:
                bw -= edge+gap
            else:
                bh -= edge+gap
        recipe = self.modules['backLayouts'][layout]
        identity = [(k, v) for k, v in fields if k in ('character', 'name', 'title', 'company')]
        details = [(k, v) for k, v in fields if k not in ('character', 'name', 'title', 'company')]
        if recipe['flow'] == 'stack' or not details:
            stacks = [(fields, (x,y,bw,bh), recipe.get('stack', .42))]
        elif recipe['flow'] == 'rows':
            a = bh*recipe['division']
            stacks = [(identity, (x,y,bw,a), .85), (details, (x,y+a+gap,bw,bh-a-gap), .08)]
        else:
            a = bw*recipe['division']
            stacks = [(identity, (x,y,a,bh), .35), (details, (x+a+gap,y,bw-a-gap,bh), .35)]
        nodes, legibility = [], 1
        columns = []
        for values, frame, stack in stacks:
            placed, factor = text_stack('back', values, frame, recipe['align'], stack, self.theme)
            nodes.extend(placed)
            if placed:
                columns.append(placed)
            legibility = min(legibility, factor)
        scene = self.scene('back', header, art, nodes, qr)
        if recipe['flow'] == 'columns' and len(columns) == 2:
            if any(column[0]['paint']['style']['maxLines'] > 3 for column in columns):
                raise NoFit('column heading exceeds three lines')
            def offset(column):
                style = column[0]['paint']['style']
                metrics = font_metrics(style['fontFamily'], style['fontWeight'], style['fontSize'],
                                       style['letterSpacing'])
                return metrics.baseline/TEXT_LAYOUT_SCALE
            lower = max(y+offset(column) for column in columns)
            upper = min(y+bh-(column[-1]['box'][1]+column[-1]['box'][3]-column[0]['box'][1])+offset(column)
                        for column in columns)
            if lower > upper:
                raise NoFit('columns cannot share a baseline within their text area')
            baseline = lower + (upper-lower)*.26
            for column in columns:
                shift = baseline-offset(column)-column[0]['box'][1]
                for item in column:
                    item['box'][1] += shift
                    item['inkBox'][1] += shift
            scene['alignments'] = [{'mode': 'baseline', 'ids': [column[0]['id'] for column in columns],
                                    'stacks': [[item['id'] for item in column] for column in columns]}]
        return scene, legibility + .15*band

    def choose(self, side, variants, builder):
        viable = []
        for order, (options, preference) in enumerate(variants):
            record = {'parameters': options}
            self.audit[side].append(record)
            try:
                scene, score = builder(**options)
            except NoFit as exc:
                record['rejected'] = str(exc)
                continue
            record['score'] = round(score+preference, 5)
            if 'compositionReview' in scene:
                record['compositionReview'] = scene['compositionReview']
            viable.append((-record['score'], order, scene, record))
        for _, _, scene, record in sorted(viable, key=lambda item: item[:2]):
            face = compile_scene(scene)
            findings = []
            rules = scene_rules(scene, self.grammar['constraints'])
            full = render_scene(face, self.profile, self.base, 1360, [], findings, rules)
            if findings:
                record['rejected'] = findings
                continue
            mobile = render_scene(face, self.profile, self.base, 340, [], findings, rules)
            if findings:
                record['rejected'] = [{'previewWidth': 340, **finding} for finding in findings]
                continue
            qr_layers = [e for e in face['elements'] if e['type'] == 'qr']
            if qr_layers:
                failures = mobile_scan_failures((mobile, full.resize(mobile.size, Image.Resampling.LANCZOS)),
                    [(e['id'], resolve(e, self.profile), bounds(e)) for e in qr_layers], 340/self.canvas[0])
                if failures is None:
                    raise ValueError('OpenCV is required to verify the requested QR code')
                if failures:
                    record['rejected'] = '340px QR payload did not decode'
                    continue
                record['qrScan'] = 'passed'
            record['selected'] = True
            return scene
        reasons = [str(r['rejected']) for r in self.audit[side] if 'rejected' in r]
        raise ValueError(f'{side}: no valid layout. ' + ' | '.join(dict.fromkeys(reasons))[:1600])
