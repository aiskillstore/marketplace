#!/usr/bin/env python3
"""思源黑体的分段登记：目录页与逐帧画面先载入只含目录自身用字的小字体，目录以外的字才载入完整字体。

完整字体（build-fonts.py 的产物）原样保留，不裁剪、不改名。这里从库内的完整字体里取出目录会显示的文字
（登记、页面、脚本与绘制代码）用到的字符，另存为改名的小字体（OFL 的保留名 'Source' 不能用在改动版上），
并把每个字重登记成两段同家族的 @font-face：先兜底的完整字体，后目录用字子集，两段的 unicode-range 互不重叠。
这样逐帧画面按文字选字体分片时，目录用字只载入子集，不会连带载入完整字体。字形轮廓与度量与完整字体
逐字相同，重建时核对。

  python3 scripts/build-font-segments.py           保证产物与当前目录会显示的文字、完整字体一致；没过期就不重建
  python3 scripts/build-font-segments.py --check   只核对，不写任何文件

核对只比对记录在生成文件里的摘要，不需要 fontTools；只有需要重建时才用到 fontTools 与 brotli。
"""
from pathlib import Path
import argparse
import hashlib
import json
import re
import sys

root = Path(__file__).resolve().parent.parent
fonts = root / 'catalog' / 'fonts'
stylesheet = root / 'catalog' / 'source-han-sans.css'
# (字重, build-fonts.py 产物里的名字)
WEIGHTS = [(300, 'Light'), (400, 'Regular'), (700, 'Bold')]
FAMILY = 'Source Han Sans SC'      # CSS 里的家族名是引用用的别名，两段共用
SOURCE_SUFFIXES = {'.js', '.jsx', '.mjs', '.css'}       # 逐帧组件目录里算作文字来源的文件
RENAME_IDS = {1, 3, 4, 6, 16, 17, 18, 20, 21, 22}   # 家族、全名、PostScript 名等；版权、商标、许可照原样保留
HEADER = ('/* 自动生成自库内完整字体与目录会显示的文字；请修改 scripts/build-font-segments.py 后运行 npm run build。Apache-2.0 */\n'
          '/* 思源黑体的 @font-face 分两段登记，每个字重先兜底的完整字体、后目录用字子集，两段的 unicode-range 互不重叠：\n'
          '   逐帧画面按文字选字体分片时，目录用字只载入子集，目录以外的字才载入完整字体。须紧随 frame.css 之后载入。\n'
          '   完整字体不裁剪、不改名；子集按 OFL 改名，字形轮廓与度量与完整字体逐字相同（重建时核对）。许可见 fonts/OFL.txt。 */\n')


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest() if path.is_file() else None


def source(name):
    return fonts / f'SourceHanSansSC-{name}.woff2'


def target(name):
    return fonts / f'WiseHanSC-{name}.catalog.woff2'


# 构建自己生成的打包文件：内容都来自下面已经取过的源码，再取一遍只会让产物随构建先后而变。
DERIVED = {'source-han-sans.css', 'registry-data.js', 'remotion-sources.js', 'remotion-player.js'}


def catalog_text():
    """目录会显示的文字：权威登记、页面、样式、目录脚本、绘制代码与逐帧组件。
    不取 catalog/assets 下的说明与来源记录——它们不参与显示，而且各工作区里未入库的文件不同，会让子集时而过期。"""
    top = root / 'catalog'
    files = [top / 'registry.json', top / 'index.html', *(p for p in top.iterdir() if p.is_file() and p.suffix in {'.js', '.css'}),
             *(top / 'effects').glob('*.js'),
             *(p for p in (top / 'remotion').rglob('*') if p.is_file() and p.suffix in SOURCE_SUFFIXES and 'node_modules' not in p.parts)]
    return ''.join(p.read_text(errors='ignore') for p in files if p.name not in DERIVED)


def catalog_text_hash():
    """目录会显示的全部字符，按码点排序后取摘要。"""
    chars = sorted({ord(c) for c in catalog_text() if ord(c) >= 0x20})
    return hashlib.sha256(json.dumps(chars).encode()).hexdigest()


def records():
    """当前目录与字体文件的摘要；缺文件记为 None。"""
    return {'text': catalog_text_hash(),
            'fonts': {name: {'source': digest(source(name)), 'target': digest(target(name))} for _, name in WEIGHTS}}


def ranges_text(points):
    """码点列表写成 CSS 的 unicode-range：连着的合成一段。"""
    parts, start, previous = [], None, None
    for point in points:
        if start is None:
            start = previous = point
            continue
        if point == previous + 1:
            previous = point
            continue
        parts.append(f'U+{start:X}' if start == previous else f'U+{start:X}-{previous:X}')
        start = previous = point
    if start is not None:
        parts.append(f'U+{start:X}' if start == previous else f'U+{start:X}-{previous:X}')
    return ','.join(parts)


def face(weight, file, ranges):
    return ('@font-face {\n'
            f'  font-family:"{FAMILY}";\n'
            '  font-style:normal;\n'
            f'  font-weight:{weight};\n'
            '  font-display:swap;\n'
            f'  src:url("fonts/{file}") format("woff2");\n'
            f'  unicode-range:{ranges};\n'
            '}\n')


def stylesheet_text(rec, ranges):
    """ranges 按字重依次给出完整字体一段、子集一段。"""
    lines = [HEADER, f'/* 记录：{json.dumps(rec, sort_keys=True, separators=(",", ":"))} */\n']
    for index, (weight, name) in enumerate(WEIGHTS):
        lines.append(face(weight, f'SourceHanSansSC-{name}.woff2', ranges[2 * index]))
        lines.append(face(weight, f'WiseHanSC-{name}.catalog.woff2', ranges[2 * index + 1]))
    return ''.join(lines)


RECORD = re.compile(r'/\* 记录：(\{[^\n]*\}) \*/\n')
RANGE = re.compile(r'  unicode-range:([^\n]+);\n')


def verify():
    """只比摘要：目录会显示的文字、完整字体、子集文件与生成文件里记的一致，生成文件其余内容与模板一致。"""
    problems = []
    if not stylesheet.is_file():
        return ['缺少 ' + str(stylesheet.relative_to(root))]
    text = stylesheet.read_text(encoding='utf-8')
    record = RECORD.search(text)
    ranges = RANGE.findall(text)
    if not record or len(ranges) != 2 * len(WEIGHTS):
        return ['生成文件的字体声明不完整：' + str(stylesheet.relative_to(root))]
    try:
        remembered = json.loads(record.group(1))
    except ValueError:
        return ['生成文件里的记录读不出来：' + str(stylesheet.relative_to(root))]
    current = records()
    if remembered['text'] != current['text']:
        problems.append('目录会显示的文字变了')
    for _, name in WEIGHTS:
        for kind in ('source', 'target'):
            if remembered['fonts'].get(name, {}).get(kind) != current['fonts'][name][kind]:
                problems.append(f'{kind}文件变了或缺失：{(source(name) if kind == "source" else target(name)).name}')
    if text != stylesheet_text(remembered, ranges):
        problems.append('生成文件被手改过')
    return problems


def rename(font):
    """改动版按 OFL 不能沿用保留名：家族、全名与 PostScript 名换成自己的名字，版权、商标与许可照原样保留。"""
    for record in font['name'].names:
        if record.nameID not in RENAME_IDS:
            continue
        value = record.toUnicode().replace('Source Han Sans SC', 'Wise Han SC').replace('SourceHanSansSC', 'WiseHanSC')
        record.string = value.encode(record.getEncoding())
    for record in font['name'].names:
        if record.nameID in RENAME_IDS and 'Source' in record.toUnicode():
            raise SystemExit(f'子集的名称里仍有保留名：nameID {record.nameID} {record.toUnicode()!r}')


def base_table_text(font):
    """BASE 表按文本展开（去掉文件头），用来比对两份字体里的这张表。"""
    import io
    buffer = io.StringIO()
    font.saveXML(buffer, tables=['BASE'])
    return re.sub(r'<ttFont[^>]*>|<head>.*?</head>', '', buffer.getvalue(), flags=re.S)


def rebuild():
    from fontTools import subset
    from fontTools.pens.recordingPen import DecomposingRecordingPen
    from fontTools.ttLib import TTFont

    wanted = sorted({ord(c) for c in catalog_text() if ord(c) >= 0x20})
    written, ranges = {}, []
    for weight, name in WEIGHTS:
        full = TTFont(source(name), recalcBBoxes=False, recalcTimestamp=False)
        original = TTFont(source(name), recalcBBoxes=False, recalcTimestamp=False)
        options = subset.Options()
        options.layout_features = ['*']        # 排版特性全部保留：标点压缩、直排与地区字形的选择与完整字体一致
        options.name_IDs = ['*']
        options.name_languages = ['*']
        options.name_legacy = True
        options.notdef_outline = True
        options.recalc_timestamp = False       # 不改写修改时间，同样的输入得到同样的文件
        # BASE 表只有按文字体系给的横排与直排基线，没有逐字数据；工具默认丢掉它，这里原样整表保留，
        # 否则目录内外的字同处一段时基线不同。
        options.drop_tables = [table for table in options.drop_tables if table != 'BASE']
        options.no_subset_tables = [*options.no_subset_tables, 'BASE']
        subsetter = subset.Subsetter(options=options)
        subsetter.populate(unicodes=wanted)
        subsetter.subset(original)
        rename(original)
        original.flavor = 'woff2'
        with target(name).open('wb') as handle:
            original.save(handle)

        # 两段的范围：子集是目录用字里有字形的字符，完整字体是其余有字形的字符；合起来正好是完整字体的字符表。
        full_cmap, part_cmap = full.getBestCmap(), original.getBestCmap()
        covered = sorted(part_cmap)
        rest = sorted(set(full_cmap) - set(part_cmap))
        assert not set(part_cmap) - set(full_cmap), '子集里出现了完整字体没有的字符'
        ranges += [ranges_text(rest), ranges_text(covered)]

        # 逐字核对：子集里的每个字符，轮廓、横排与直排度量、直排原点都与完整字体相同；全局度量与 BASE 表整表相同。
        part = TTFont(target(name), recalcBBoxes=False, recalcTimestamp=False)
        full_glyphs, part_glyphs = full.getGlyphSet(), part.getGlyphSet()
        for point, glyph in part_cmap.items():
            reference = full_cmap[point]
            a, b = DecomposingRecordingPen(full_glyphs), DecomposingRecordingPen(part_glyphs)
            full_glyphs[reference].draw(a)
            part_glyphs[glyph].draw(b)
            assert a.value == b.value, f'{name} 的轮廓不同：U+{point:04X}'
            assert full['hmtx'].metrics[reference] == part['hmtx'].metrics[glyph], f'{name} 的横排度量不同：U+{point:04X}'
            assert full['vmtx'].metrics[reference] == part['vmtx'].metrics[glyph], f'{name} 的直排度量不同：U+{point:04X}'
            vorg_full, vorg_part = full['VORG'], part['VORG']
            origin_full = vorg_full.VOriginRecords.get(reference, vorg_full.defaultVertOriginY) if hasattr(vorg_full, 'VOriginRecords') else None
            origin_part = vorg_part.VOriginRecords.get(glyph, vorg_part.defaultVertOriginY) if hasattr(vorg_part, 'VOriginRecords') else None
            assert origin_full == origin_part, f'{name} 的直排原点不同：U+{point:04X}'
        for table, attributes in (('hhea', ('ascent', 'descent', 'lineGap')),
                                  ('OS/2', ('sxHeight', 'sTypoAscender', 'sTypoDescender', 'sTypoLineGap', 'usWinAscent', 'usWinDescent'))):
            for attribute in attributes:
                assert getattr(full[table], attribute) == getattr(part[table], attribute), f'{name} 的 {table}.{attribute} 全局度量不同'
        assert base_table_text(full) == base_table_text(part), f'{name} 的 BASE 表与完整字体不同'
        written[name] = {'glyphs': len(part_cmap), 'rest': len(rest), 'bytes': target(name).stat().st_size}
    stylesheet.write_text(stylesheet_text(records(), ranges), encoding='utf-8')
    return written


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    problems = verify()
    if problems and args.check:
        raise SystemExit('思源黑体分段登记过期，请运行 npm run build（重建需要 fontTools 与 brotli）：' + '；'.join(problems))
    if problems:
        written = rebuild()
        problems = verify()
        if problems:
            raise SystemExit('重建后仍不一致：' + '；'.join(problems))
        for _, name in WEIGHTS:
            print(f'{target(name).name}：目录用字 {written[name]["glyphs"]} 个，轮廓与度量与完整字体相同；'
                  f'完整字体承接其余 {written[name]["rest"]} 个字符。')
    else:
        print('思源黑体分段登记与目录会显示的文字、完整字体一致。')


if __name__ == '__main__':
    sys.exit(main())
