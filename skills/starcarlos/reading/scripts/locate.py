"""Read-only local lookup. Unit numbers are 1-based, never printed page numbers."""
import argparse
from html.parser import HTMLParser
from pathlib import Path
import posixpath
import re
import sys
from urllib.parse import unquote, urlsplit
from xml.etree import ElementTree as ET
from zipfile import ZipFile


class Text(HTMLParser):
    HIDDEN = {'head', 'title', 'script', 'style'}
    BLOCKS = {
        'address', 'article', 'aside', 'blockquote', 'br', 'caption', 'dd', 'details',
        'div', 'dl', 'dt', 'fieldset', 'figcaption', 'figure', 'footer', 'form',
        'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hgroup', 'hr', 'li', 'main',
        'nav', 'ol', 'p', 'pre', 'section', 'summary', 'table', 'td', 'th', 'tr', 'ul',
    }

    def __init__(self):
        super().__init__()
        self.parts = []
        self.hidden = None

    def handle_starttag(self, tag, attrs):
        if self.hidden:
            return
        tag = tag.rsplit('}', 1)[-1].lower()
        if tag in self.HIDDEN:
            self.hidden = tag
        elif tag in self.BLOCKS:
            self.parts.append(' ')

    def handle_endtag(self, tag):
        tag = tag.rsplit('}', 1)[-1].lower()
        if tag == self.hidden:
            self.hidden = None
        elif tag in self.BLOCKS:
            self.handle_data(' ')

    def handle_data(self, data):
        if not self.hidden:
            self.parts.append(data)

    def unknown_decl(self, data):
        if data.startswith('CDATA['):
            self.handle_data(data[6:])

    # XMLParser delivers CDATA as literal text. Share the same filters with HTMLParser.
    start = handle_starttag
    end = handle_endtag
    data = handle_data


def page_text(source):
    text = Text()
    try:
        ET.fromstring(source, parser=ET.XMLParser(target=text))
    except ET.ParseError:
        # Older HTML and undeclared named entities need the permissive parser.
        text = Text()
        text.feed(source)
        text.close()
    return ''.join(text.parts)


def epub(path, unit):
    with ZipFile(path) as z:
        def read(name):
            if z.getinfo(name).file_size > 32 * 1024**2:
                raise ValueError('EPUB 内单个文档过大，请只提供所需章节')
            return z.read(name)

        meta = ET.fromstring(read('META-INF/container.xml'))
        opf = meta.find('.//{*}rootfile')
        if opf is None:
            raise ValueError('找不到 EPUB 书目文件')
        name = opf.attrib['full-path']
        book = ET.fromstring(read(name))
        files = {x.attrib['id']: x.attrib['href'] for x in book.findall('.//{*}manifest/{*}item')}
        for i, ref in enumerate(book.findall('.//{*}spine/{*}itemref'), 1):
            if unit and unit != i:
                continue
            href = files[ref.attrib['idref']]
            member = posixpath.normpath(posixpath.join(posixpath.dirname(name), unquote(urlsplit(href).path)))
            data = read(member)
            encoding = 'utf-16' if data.startswith((b'\xff\xfe', b'\xfe\xff')) else 'utf-8-sig'
            yield f'EPUB {i} · {member}', page_text(data.decode(encoding))


def units(path, unit):
    kind = path.suffix.lower()
    if kind == '.epub':
        yield from epub(path, unit)
    elif kind == '.pdf':
        try:
            from pypdf import PdfReader
        except ImportError:
            raise ValueError('此 Python 环境缺少 pypdf，请使用本地 PDF 阅读工具')
        pdf = PdfReader(path)
        if pdf.is_encrypted and not pdf.decrypt(''):
            raise ValueError('PDF 已加密，请提供可读摘录')
        for i in ([unit] if unit else range(1, len(pdf.pages) + 1)):
            if i <= len(pdf.pages):
                yield f'PDF 页序 {i}', pdf.pages[i - 1].extract_text() or ''
    elif kind in ('.txt', '.md', '.markdown'):
        for i, block in enumerate(re.split(r'\n\s*\n', path.read_text(encoding='utf-8-sig').strip()), 1):
            if not unit or unit == i:
                yield f'段落 {i}', block
    else:
        raise ValueError('支持 EPUB、PDF、UTF-8 TXT 和 Markdown')


def read_window(path, unit, start, chars):
    """Print a single bounded slice of the same normalized text used by lookup."""
    for label, raw in units(path, unit):
        text = ' '.join(raw.split())
        if not text:
            print(label, '［无可提取文本，请核查原页］', file=sys.stderr)
            return 1
        if start >= len(text):
            raise ValueError(f'起点超出单元范围，当前单元共 {len(text)} 字符，请核对版本与定位词')
        end = min(start + chars, len(text))
        print(f'{label} · 字符 [{start},{end}) / {len(text)}')
        print(text[start:end])
        if end < len(text):
            print(f'接读 --unit {unit} --read --start {end}')
        else:
            print('本单元提取文本到此为止，请按阅读范围核对后续单元。')
        return 0
    raise ValueError('没有此单元或未找到正文目录')


def lookup(path, pattern, unit, limit, notices=sys.stderr):
    count = hits = empty = 0
    for label, raw in units(path, unit):
        count += 1
        text = ' '.join(raw.split())
        if not text:
            empty += 1
        if not pattern:
            print(label, text[:240 if unit else 70] or '［无可提取文本］')
            hits += 1
        else:
            for match in pattern.finditer(text):
                print(label, f'· 命中 [{match.start()},{match.end()})',
                      text[max(0, match.start()-100):match.end()+100])
                hits += 1
                if hits >= limit:
                    break
        if hits >= limit:
            print('已达上限，其余未核查。', file=notices)
            break
    if not count:
        raise ValueError('没有此单元或未找到正文目录')
    if empty:
        print(f'{empty} 个单元无可提取文本，可能有空白页或扫描页，需查看原页。', file=notices)
    if not hits:
        print('在已提取文本中未命中，请核对版本、同义词或扫描页。', file=notices)
        return 1
    return 0


def search_pattern(term):
    # Keep explicit English word breaks, allowing line wraps and spaced CJK elsewhere.
    words = term.split()
    parts = []
    for i, word in enumerate(words):
        if i:
            pair = words[i-1][-1] + word[0]
            parts.append(r'\s+' if pair.isascii() and pair.isalnum() else r'\s*')
        parts.append(r'\s*'.join(map(re.escape, word)))
    return re.compile(''.join(parts), re.I) if parts else None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('book', type=Path)
    parser.add_argument('term', nargs='?', default='')
    parser.add_argument('--also', type=Path, action='append', default=[],
                        help='附加资料，可多次指定。--limit 对每份资料单独生效')
    parser.add_argument('--unit', type=int)
    parser.add_argument('--limit', type=int, help='每份资料最多展示条数，默认 8')
    parser.add_argument('--read', action='store_true', help='连续查看一个指定单元的文本，不跨单元')
    parser.add_argument('--start', type=int, help='合并空白后从零计数的字符起点，默认 0')
    parser.add_argument('--chars', type=int, help='每次读取字符数，默认 1600，最多 5000')
    args = parser.parse_args()
    if args.read:
        if not args.unit or args.unit < 1 or args.term or args.also or args.limit is not None:
            parser.error('--read 要指定一个正数 --unit，不与关键词、--also 或 --limit 同用')
        start = args.start if args.start is not None else 0
        chars = args.chars if args.chars is not None else 1600
        if start < 0 or not 1 <= chars <= 5000:
            parser.error('起点须非负，读取字符数须在 1 至 5000 之间')
        return read_window(args.book, args.unit, start, chars)
    if args.start is not None or args.chars is not None:
        parser.error('--start 和 --chars 仅用于 --read')
    if args.limit is None:
        args.limit = 8
    if args.limit < 1 or (args.unit is not None and args.unit < 1):
        parser.error('单元序号和条数必须为正数')
    if args.also and args.unit is not None:
        parser.error('不同资料的单元编号不可直接对齐，请分开使用 --unit')
    pattern = search_pattern(args.term)
    if not args.also:
        return lookup(args.book, pattern, args.unit, args.limit)

    # Keep each source's hits, no-match notices and errors together even when piped.
    seen = set()
    unreadable = False
    matched = False
    for path in [args.book, *args.also]:
        try:
            key = path.resolve()
            if key in seen:
                continue
            seen.add(key)
            print(f'【资料 {len(seen)}】{path}')
            if lookup(path, pattern, None, args.limit, notices=sys.stdout) == 0:
                matched = True
        except Exception as exc:
            unreadable = True
            print(f'{path} 读取未完成（{type(exc).__name__}）：{exc}')
    if unreadable:
        return 2
    return 0 if matched else 1


if __name__ == '__main__':
    try:
        sys.exit(main())
    except Exception as exc:
        sys.exit(f'读取未完成（{type(exc).__name__}）：{exc}')
