"""Expand reusable, parameterized marks into editable scene nodes."""
from functools import lru_cache
from math import cos, radians, sin

from card_templates import element
from card_text import FONT_FILES, TEXT_LAYOUT_SCALE, clusters, fallback_glyphs, metrics_for, missing_glyphs
from design_ir import group, node


def in_frame(frame, box):
    x, y, w, h = frame
    u, v, s, t = box
    return (x + w*u, y + h*v, w*s, h*t)


def select_marks(grammar, library, density):
    decoration = grammar['decoration']
    ordered = [decoration['motif'], *decoration['optional']]
    if len(set(ordered)) != len(ordered):
        raise ValueError('The motif and optional marks must be distinct')
    # A recipe declares compatible marks in dependency order. Density only
    # takes a prefix, so removing optional marks cannot orphan a dependency.
    for i, mark in enumerate(ordered):
        spec = library[mark]
        missing = set(spec.get('requires', ())) - set(ordered[:i])
        conflicts = set(spec.get('excludes', ())) & set(ordered)
        if missing or conflicts:
            raise ValueError(f'{mark}: required predecessors {sorted(missing)}, conflicts {sorted(conflicts)}')
    cap = min(len(ordered), decoration['maxGroups'])
    count = {'sparse': 1, 'medium': min(3, cap), 'rich': cap}[density]
    return ordered[:count]


def resolve_tokens(value, colors):
    if isinstance(value, list):
        return [resolve_tokens(v, colors) for v in value]
    return colors[value[1:]] if isinstance(value, str) and value.startswith('$') else value


@lru_cache(maxsize=256)
def font_metrics(family, weight, size, tracking):
    return metrics_for({'fontFamily': family, 'fontWeight': weight, 'fontSize': size,
                        'letterSpacing': tracking, 'height': 1.18}, TEXT_LAYOUT_SCALE)


@lru_cache(maxsize=512)
def covered_family(text, preferred):
    # The portable JP fallback is not necessarily installed on the App device.
    # Prefer one of the actual App families that can paint the entire run.
    for family in dict.fromkeys((preferred, *FONT_FILES)):
        if not fallback_glyphs(text, family) and not missing_glyphs(text, family):
            return family
    return preferred


def display_text(word, box, spec, theme):
    family = covered_family(word, theme['heading'])
    weight = theme['weight']
    width, height = box[2:]
    if spec.get('vertical'):
        word = ''.join(list(clusters(word))[:2])
        size = int(min(width * .83, height / 3))
        if size < 3:
            return None
        return word, {'writingMode': 'vertical', 'columnLength': 2, 'maxLines': 1,
                      'fontFamily': family, 'fontWeight': weight, 'fontSize': size, 'height': 1.18}
    # Binary search using actual glyph ink. The required information layer
    # elsewhere always carries the full name, including for a long monogram.
    word = ' '.join(word.split())
    low, high, best = 1, max(1, int(height * spec['scale'])), 0
    while low <= high:
        size = (low + high) // 2
        m = font_metrics(family, weight, size, 0)
        if m.width(word) <= (width-.3)*TEXT_LAYOUT_SCALE and m.required_height([word]) <= (height-.3)*TEXT_LAYOUT_SCALE:
            low, best = size+1, size
        else:
            high = size-1
    if not best:
        return None
    return word, {'fontFamily': family, 'fontWeight': weight, 'fontSize': best, 'height': 1.18,
                  'align': 'center', 'maxLines': 1}


def primitive_group(side, mark, frame, priority, catalog, theme, word, anchor, params=None):
    params = params or {}
    scale = params.get('scale', 1)
    frame = in_frame(frame, ((1-scale)/2, (1-scale)/2, scale, scale))
    children = []
    for index, spec in enumerate(catalog[mark]['layers']):
        repeat = spec.get('repeat', {})
        count = params.get('count', repeat['count']) if repeat else 1
        step = (repeat.get('count', 1)-1)/max(1, count-1)
        for i in range(count):
            u, v, w, h = spec['box']
            box = in_frame(frame, (u+i*step*repeat.get('dx', 0), v+i*step*repeat.get('dy', 0), w, h))
            style = {k: resolve_tokens(v, theme['colors']) for k, v in spec['style'].items()}
            if spec['type'] in ('shape', 'gradient_rect'):
                style.setdefault('radius', 0)
            props = {k: spec[k] for k in ('opacity', 'rotation') if k in spec}
            if 'opacity' in params:
                props['opacity'] = props.get('opacity', 1)*params['opacity']
            if spec['type'] == 'line' and props.get('rotation'):
                # Preserve ray endpoints inside a shallow header or tall column.
                x, y, width, height = box
                angle = radians(props['rotation'])
                length = min(width, frame[2]/max(.001, abs(cos(angle))), frame[3]/max(.001, abs(sin(angle))))
                box = (x+(width-length)/2, y, length, height)
            role = 'decoration'
            if spec['type'] == 'text':
                lettering = display_text(word, box, spec, theme)
                if lettering is None:
                    continue
                props['fallback'], style = lettering
                style['color'] = theme['bodyInk'][side]
                role = 'decorative_text'
            eid = f'{side}_{mark}_{index}_{i}'
            layer = element(eid, spec['type'], box, style, **props)
            children.append(node(eid, role, anchor, layer))
    return group(mark, priority, children)
