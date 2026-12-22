"""Measure portable text with the same font, line breaks and baseline used to paint it."""
import struct
import unicodedata
from dataclasses import dataclass
from functools import cached_property, lru_cache
from math import ceil

from card_fonts import FONTS, cached_font, sources

FONT_FILES = {'Noto Sans SC': 'noto-sans-sc.ttf', 'Noto Serif SC': 'noto-serif-sc.ttf', 'ChillRoundF': 'chill-round.ttf'}
FALLBACK_FILE = 'kiraify-jp-fallback.ttf'
TEXT_LAYOUT_SCALE = 8
OPENING = '([{「『【〈《（［｛〔〖“‘'
CLOSING = ')]}、。，．！？：；」』】〉》）］｝〕〗”’…!?.,:;'


def family_path(family):
    installed = cached_font(family)
    if installed is not None:
        return installed
    if family in FONT_FILES:
        return FONTS / FONT_FILES[family]
    if sources().get(family, {}).get('install'):
        raise ValueError(f'Portable font missing: {family}; run card_studio.py fetch-fonts {family}')
    raise ValueError(f'Portable font unsupported: {family}; run card_templates.py fonts --portable or use native rendering')


def font_for(style, scale):
    return load_font(family_path(style.get('fontFamily', 'Noto Sans SC')), style, scale)


def load_font(filename, style, scale):
    from PIL import ImageFont
    font = ImageFont.truetype(str(FONTS / filename), max(1, round(style.get('fontSize', 14) * scale)))
    font._kira_variable_weight = False
    try:
        axes = font.get_variation_axes()
        font.set_variation_by_axes([float(style.get('fontWeight', a['default'])) if a['name'] == b'Weight' else a['default'] for a in axes])
        font._kira_variable_weight = any(a['name'] == b'Weight' for a in axes)
    except OSError:
        pass
    return font


@lru_cache(maxsize=12)
def cmap_coverage(filename):
    data = (FONTS / filename).read_bytes()
    tables = struct.iter_unpack('>4sIII', data[12:12 + 16 * struct.unpack_from('>H', data, 4)[0]])
    cmap = next(offset for tag, _, offset, _ in tables if tag == b'cmap')
    count = struct.unpack_from('>H', data, cmap + 2)[0]
    records = list(struct.iter_unpack('>HHI', data[cmap + 4:cmap + 4 + 8 * count]))
    unicode_tables = {struct.unpack_from('>H', data, cmap + offset)[0]: cmap + offset
                      for platform, encoding, offset in records if platform == 0 or (platform == 3 and encoding in (1, 10))}
    if 12 in unicode_tables:
        start = unicode_tables[12]
        count = struct.unpack_from('>I', data, start + 12)[0]
        groups = struct.iter_unpack('>III', data[start + 16:start + 16 + count * 12])
        return {code for first, last, glyph in groups for code in range(first + (glyph == 0), last + 1)}
    if 4 not in unicode_tables:
        raise ValueError(f'{filename}: expected a Unicode cmap in bundled font')
    start = unicode_tables[4]
    segments = struct.unpack_from('>H', data, start + 6)[0] // 2
    end_codes = struct.unpack_from(f'>{segments}H', data, start + 14)
    first_codes, deltas, range_offsets = (
        struct.unpack_from(f'>{segments}H', data, start + 16 + i * segments * 2) for i in (1, 2, 3)
    )
    range_start = start + 16 + 6 * segments
    result = set()
    for i, (first, last, delta, offset) in enumerate(zip(first_codes, end_codes, deltas, range_offsets)):
        for code in range(first, last + 1):
            glyph = struct.unpack_from('>H', data, range_start + 2 * i + offset + 2 * (code - first))[0] if offset else code
            if (glyph or not offset) and (glyph + delta) & 0xFFFF:
                result.add(code)
    return result


def fallback_glyphs_for_path(text, primary_path):
    primary = cmap_coverage(str(primary_path))
    fallback = cmap_coverage(FALLBACK_FILE)
    return list(dict.fromkeys(c for c in unicodedata.normalize('NFC', text)
                              if ord(c) not in primary and ord(c) in fallback))


def fallback_glyphs(text, family):
    return fallback_glyphs_for_path(text, family_path(family))


def missing_glyphs(text, family):
    primary = cmap_coverage(str(family_path(family)))
    fallback = cmap_coverage(FALLBACK_FILE)
    return list(dict.fromkeys(c for c in unicodedata.normalize('NFC', text) if ord(c) not in primary and ord(c) not in fallback and (
        not c.isspace() and unicodedata.category(c) != 'Cf'
        and not 0xFE00 <= ord(c) <= 0xFE0F and not 0xE0100 <= ord(c) <= 0xE01EF
    )))


def clusters(text):
    group = ''
    for char in text:
        if group and not (unicodedata.category(char).startswith('M') or char == '\u200d' or group.endswith('\u200d')):
            yield group
            group = ''
        group += char
    if group:
        yield group


def breakable(left, right):
    if left[-1] in OPENING or right[0] in CLOSING:
        return False
    if left[-1] in '\u00a0\u202f' or right[0] in '\u00a0\u202f':
        return False
    return (left.isspace() or left[-1] in '-/‐'
            or unicodedata.east_asian_width(left[0]) in 'WF'
            or unicodedata.east_asian_width(right[0]) in 'WF')


@dataclass
class TextMetrics:
    font: object
    spacing: float
    line_height: float
    stroke: int
    bold: int
    style: dict
    scale: float

    @cached_property
    def fallback(self):
        return load_font(FALLBACK_FILE, self.style, self.scale)

    @property
    def baseline(self):
        return ceil(self.font.size * .92)

    def runs(self, text):
        fallback = set(fallback_glyphs_for_path(text, self.font.path))
        if not self.spacing and not fallback:
            return [(self.font, text)]
        runs = []
        for cluster in clusters(text):
            font = self.fallback if any(c in fallback for c in cluster) else self.font
            if not self.spacing and runs and runs[-1][0] is font:
                runs[-1] = (font, runs[-1][1] + cluster)
            else:
                runs.append((font, cluster))
        return runs

    def bounds(self, text):
        left = top = right = bottom = offset = 0
        for font, run in self.runs(text):
            x0, y0, x1, y1 = font.getbbox(run, anchor='ls', stroke_width=self.stroke + self.bold)
            left, top = min(left, x0 + offset), min(top, y0)
            right, bottom = max(right, x1 + offset), max(bottom, y1)
            offset += font.getlength(run) + self.spacing
        return left, top, max(right, offset - self.spacing if text else 0), bottom

    def width(self, text):
        left, _, right, _ = self.bounds(text)
        return right - left

    def wrap(self, text, width):
        lines = []
        normalized = unicodedata.normalize('NFC', text).replace('\r\n', '\n').replace('\r', '\n').replace('\t', '    ')
        for paragraph in normalized.split('\n'):
            units = list(clusters(paragraph))
            start = cursor = 0
            last_break = None
            while cursor < len(units):
                if cursor > start and breakable(units[cursor - 1], units[cursor]):
                    last_break = cursor
                candidate = ''.join(units[start:cursor + 1]).rstrip()
                if self.width(candidate) > width and cursor > start:
                    end = last_break if last_break is not None else cursor
                    lines.append(''.join(units[start:end]).rstrip())
                    start = end
                    while start < len(units) and units[start].isspace():
                        start += 1
                    cursor, last_break = start, None
                else:
                    cursor += 1
            if start < len(units) or not units:
                lines.append(''.join(units[start:]).rstrip())
        return lines

    def required_height(self, lines):
        # Keep the same baseline across styles of glyph within one text box.
        return max((i * self.line_height + max(self.font.size, self.baseline + self.bounds(line)[3])
                    for i, line in enumerate(lines)), default=0)


def metrics_for(style, scale):
    font = font_for(style, scale)
    stroke = max(0, round(style.get('strokeWidth', 0) * scale))
    bold = 0 if font._kira_variable_weight else round(font.size * max(0, style.get('fontWeight', 400) - 500) / 200 * .018)
    return TextMetrics(font, style.get('letterSpacing', 0) * scale, font.size * style.get('height', 1.2), stroke, bold,
                       style, scale)


def horizontal_layout(value, style, scale, size):
    metrics = metrics_for(style, scale)
    lines = metrics.wrap(value, size[0])
    line_limit = style.get('maxLines', 1)
    visible = []
    for line in lines[:line_limit]:
        if metrics.required_height(visible + [line]) > size[1]:
            break
        visible.append(line)
    widest = max(map(metrics.width, lines), default=0)
    clipped_top = any(metrics.baseline + metrics.bounds(line)[1] < 0 for line in visible)
    return metrics, lines, visible, widest, clipped_top
