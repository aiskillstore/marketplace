"""Offline structural observations of a sample. No text, names or award inference leave this module."""
from __future__ import annotations

from collections import Counter
from hashlib import sha256
from pathlib import Path
import re
from statistics import median
import unicodedata
from zipfile import ZipFile

from docx_xml_utils import W, load_part, paragraph_text


MAX_PAGES = 40
MAX_PARAGRAPHS = 6000
MAX_XML = 16 * 1024 * 1024
SIDES = ("top", "right", "bottom", "left")

# Whole headings only. A label in a running sentence is not a section.
HEADINGS = {
    "summary": r"(?:executive |project )?summary|abstract|overview|(?:项目|内容)?(?:摘要|概要|简介|概述)",
    "context": r"introduction|(?:research |project )?background|history|literature review|related work|引言|绪论|前言|(?:项目|研究|行业|问题)?背景(?:与意义)?|文献综述|国内外研究现状",
    "problem": r"defining the problem|(?:the |research )?problem(?: definition| statement| formulation)?|statement of (?:the )?problem|(?:research )?objectives?|research questions?|(?:研究|项目)?目标|(?:研究|待解决)?问题|问题(?:的)?(?:提出|定义|重述|分析|描述)|需求分析",
    "gap": r"research gaps?|unmet needs?|challenges?|pain points?|(?:行业|用户)?痛点(?:分析)?|现有(?:不足|问题)|研究空白|关键挑战",
    "method": r"(?:research |materials and )?methods?|methodology|assumptions?|data(?: collection| sources?)?|variables?|(?:the )?model(?: development| execution| formulation| refinement)?|analysis|(?:研究|实验|建模|分析)?方法|模型(?:的)?(?:建立|构建|求解|建立与求解|假设)|假设(?:与说明)?|符号说明|技术路线|数据(?:来源|采集|处理|分析)",
    "design": r"(?:system |product |experimental |solution )?design|implementation|prototype|(?:our |proposed )?solution|architecture|(?:系统|产品|实验|方案|总体|创新)?设计|(?:解决|设计|实施|技术)?方案|系统架构|创新点|核心技术",
    "results": r"(?:experimental |research |main )?(?:results|findings|outcomes)(?: and discussion)?|(?:实验|研究|测试|分析|计算|模拟)?结果(?:与分析|与讨论|分析)?|项目成果|实施成效",
    "validation": r"(?:model |experimental )?validation|evaluation|testing|(?:sensitivity|robustness|error) analysis|(?:模型|实验|性能)?(?:验证|检验|测试)|(?:灵敏度|敏感性|稳定性|误差|鲁棒性)分析",
    "discussion": r"discussion|interpretation|讨论|结果讨论|分析与讨论|模型评价",
    "impact": r"(?:social |environmental |economic )?impact(?: assessment)?|implications|benefits?|(?:社会|经济|环境)?(?:效益|影响|价值)(?:分析)?|应用前景|推广价值",
    "feasibility": r"feasibility(?: analysis)?|business model|budget|(?:risk|market|cost) analysis|financial plan|可行性(?:分析)?|商业模式|财务(?:分析|计划)|市场分析|风险(?:分析|管理)|经费预算",
    "limits": r"limitations?|strengths and weaknesses|future work|further studies|(?:研究|模型)?(?:局限性?|优缺点|不足)|不足与展望|未来工作",
    "conclusion": r"conclusions?(?: and recommendations)?|recommendations?|(?:研究)?(?:结论|总结)(?:与展望|和建议|与建议)?|结语|展望",
    "references": r"references|works cited|bibliography|参考文献|参考资料",
    "appendix": r"(?:code )?appendi(?:x|ces)(?: [a-z0-9])?|附录[一二三四五六七八九十a-z0-9]?",
}
JA_HEADINGS = {
    "summary": r"要旨|要約|概要|抄録|研究概要|論文要旨",
    "context": r"はじめに|序論|序章|(?:研究の?)?背景(?:(?:と|・)(?:目的|問題意識))?|先行研究|関連研究",
    "problem": r"(?:本研究|研究|分析|調査)の?(?:テーマと)?目的|目的|問題設定|問題意識|課題設定|研究課題|仮説|動機と目的",
    "gap": r"先行研究の課題|現状と課題|既存研究の課題|問題点",
    "method": r"(?:(?:調査|研究|分析|解析|実験|推定|統計解析)の?)?(?:方法|手法|方針)(?:と手順)?|(?:使用|利用|分析|対象)?データ(?:セット)?(?:の概要|の説明|と方法|と分析方法|と分析手法|の収集|の前処理|の加工)?|(?:重回帰|回帰)?分析(?:モデル|対象)?|統計解析|モデル(?:の構築|の作成|の推定)?|変数の定義",
    "design": r"実験計画|提案手法|システム設計|設計|開発|提案|実装",
    "results": r"(?:(?:研究|実験|(?:データ)?分析|推定|解析|調査|検証|シミュレーション)の?)?結果(?:と考察)?",
    "validation": r"検証|評価|精度評価|感度分析|仮説検証|モデルの(?:評価|検証)|妥当性の検証",
    "discussion": r"考察|結果の(?:考察|解釈)|総合考察|分析と考察|議論",
    "impact": r"効果|社会的意義|波及効果|政策的含意|示唆",
    "feasibility": r"実現可能性|費用対効果",
    "limits": r"今後の(?:課題|展望|課題と展望)|本研究の限界|研究の限界|限界と課題",
    "conclusion": r"おわりに|終わりに|結び|提言|(?:本研究の)?(?:結論|まとめ)(?:と(?:今後の)?(?:課題|展望))?",
    "references": r"参考文献|引用文献|参考資料|参考サイト|参考文献・資料",
    "appendix": r"付録|補論|補足資料",
}
LABELS = re.compile("|".join(f"(?P<{key}>{expr}|{JA_HEADINGS[key]})" for key, expr in HEADINGS.items()), re.I)
PREFIX = re.compile(r"^(?:(?:chapter\s+)?\(?\d+(?:[.-]\d+)*|[ivxlcdm]+(?=[\s.:)])|[(（]?[一二三四五六七八九十]+[)）]?|第[一二三四五六七八九十\d]+[章节節])[\s.、:)]*", re.I)
ROSTER = re.compile(r"获奖(?:作品|学生|团队|者|人员|项目)?(?:名单|结果公示|公示)|获奖情况一览表|名单公示|(?:入賞|受賞)(?:作品|者|論文|チーム)(?:一覧|名簿)|(?:list of (?:the )?(?:prize )?winners|(?:winners?|awardees?|prizewinners?) (?:list|roster))\b", re.I)
CAPTION = re.compile(r"^(?P<label>fig(?:ure)?s?\.?|tables?|图|図|表)\s*[-.]?\s*(?:[a-z]?\d+(?:[.-]\d+)*[a-z]?|[一二三四五六七八九十]+)(?:\s*(?:and|&|、|和)\s*\d+(?:[.-]\d+)*)?", re.I)
INLINE_REF = re.compile(r"^(?:shows?|lists?|presents?|depicts?|illustrates?|gives?|is|are|was|provides?|summari[sz]es?)\b|^(?:所示|中|显示|表明|为|可见|给出|展示|说明|是|から|より|は|に|で|が|を|の|と|参照|[,，])", re.I)
FIGURES = {
    "map": r"\b(?:heat\s*)?maps?\b|地图|分布图|热力图|地図|マップ",
    "flow": r"flow\s*charts?|workflow|process flow|流程图|技术路线|フロー|手順図",
    "photo": r"\bphoto(?:graph)?s?\b|照片|实物图|现场图|写真",
    "plot": r"scatter|plots?\b|curves?\b|散点图|曲线|拟合图|散布図|曲線|箱ひげ図|プロット",
    "chart": r"charts?\b|graphs?\b|histogram|柱状图|条形图|折线图|饼图|直方图|グラフ|ヒストグラム",
    "diagram": r"diagram|schematic|architecture|示意图|架构图|结构图|原理图|概念図|模式図|構成図",
}


def _heading(text):
    if re.search(r"\.{3}|…|\t\s*\d+\s*$", text):
        return None
    label = text.partition(":")[0]
    if len(label) > 90:
        return None
    label = PREFIX.sub("", label.strip(), count=1).strip(" .、-【】[]")
    label = re.sub(r"(?<=[\u3040-\u30ff\u3400-\u9fff])\s+(?=[\u3040-\u30ff\u3400-\u9fff])", "", label)
    match = LABELS.fullmatch(label)
    return match.lastgroup if match else None


def _caption(text):
    text = text.lstrip("[【〈< ")
    match = CAPTION.match(text)
    if match is None or len(text) > 220:
        return None
    suffix = text[match.end():].strip()
    if not suffix or INLINE_REF.match(suffix) or (not suffix.startswith((":", ".", "–", "-")) and
                                    re.search(r"[。.!?]$", suffix) and len(suffix) > 75):
        return None
    if match["label"].lower().startswith(("tab", "表")):
        return "table", "table"
    return "figure", next((key for key, expr in FIGURES.items() if re.search(expr, suffix, re.I)), "unknown")


def _mode(values):
    return values.most_common(1)[0][0] if values else None


def _middle(values):
    return round(median(values), 1) if values else None


def _nearest(start, end, targets, limit):
    # Relative to the object. Leave ambiguous or distant matches unclassified.
    guesses = [(start - b, "below") if b <= start else (a - end, "above")
               for a, b in targets if b <= start or end <= a]
    if not guesses:
        return "unknown"
    distance, direction = min(guesses)
    if distance > limit or (distance, "above") in guesses and (distance, "below") in guesses:
        return "unknown"
    return direction


# A signal is a rhetorical clue. It never establishes truth or causation.
MOVES = re.compile(
    r"(?P<question>需要解决|研究问题|旨在|目标是|目的は|明らかにする|\b(?:we ask|our goal|aims? to|research question)\b)"
    r"|(?P<baseline>对照组|基线|原方案|相比|相较|比較|対照群|\b(?:baseline|compared (?:with|to)|control group|benchmark)\b)"
    r"|(?P<method>采用|建立模型|使用|通过|を用い|を使[いう]|\b(?:we (?:use[ds]?|model(?:ed)?|fit|apply|applied)|using)\b)"
    r"|(?P<evidence>如[图表]\s*\d|数据显示|实测|结果显示|結果から|図\s*\d|表\s*\d|\b(?:fig(?:ure)?\.?|table)\s*\d|\b(?:we found|results show|observed)\b)"
    r"|(?P<inference>这表明|由此|因此|说明了|考えられ|示唆|\b(?:therefore|suggests? that|implies|we conclude)\b)"
    r"|(?P<boundary>但仍|不能说明|尚未|仅适用|局限|ただし|限界|今後の課題|\b(?:however|cannot|limited to|uncertainty|limitation)\b)", re.I)


class _Profile:
    def __init__(self, fmt):
        self.result = {
            "format": fmt, "usable": False, "reasons": [], "warnings": [],
            "language": "other", "pages": None, "sampled_pages": [], "text_chars": 0,
            "text_sha256": None, "functions": [], "sections": [],
            "layout": {"body_pt": None, "heading_pt": None, "margins_mm": dict.fromkeys(SIDES),
                       "whitespace_ratio": None, "columns": None, "chars_per_page": None, "style": "unknown"},
            "visuals": {"images": 0, "tables": 0, "figure_captions": 0, "table_captions": 0,
                        "figure_position": "unknown", "table_position": "unknown", "types": [],
                        "figures_per_page": None, "image_area_ratio": None, "examples": []},
        }
        self.layout = self.result["layout"]
        self.visuals = self.result["visuals"]
        self.digest = sha256()
        self.section = None
        self.moves = []
        self.result["argument_signals"] = self.moves
        self.body_sizes, self.heading_sizes = Counter(), Counter()
        self.positions = {"table": set(), "figure": set()}
        self.chinese = self.kana = self.latin = self.letters = self.prose = self.lines = 0

    def warn(self, reason):
        if reason not in self.result["warnings"]:
            self.result["warnings"].append(reason)

    def observe(self, text, locator, size, targets, interval, distance, allow_heading=True):
        text = unicodedata.normalize("NFKC", text).replace("\u200b", "").strip()
        if not text:
            return
        compact = "".join(text.casefold().split())
        self.digest.update(compact.encode("utf-8"))
        n = len(compact)
        self.result["text_chars"] += n
        self.latin += len(re.findall("[a-z]", compact))
        self.chinese += len(re.findall("[\u3400-\u9fff]", compact))
        self.kana += len(re.findall("[ぁ-ゖァ-ヺ]", compact))
        letters = sum(c.isalpha() for c in compact)
        self.letters += letters
        if self.lines < 20 and n < 100 and ROSTER.search(text) and "roster" not in self.result["reasons"]:
            self.result["reasons"].append("roster")
        self.lines += 1
        function = _heading(text) if allow_heading else None
        if function:
            self.section = function
            if function not in self.result["functions"]:
                self.result["functions"].append(function)
            section = {"function": function, "locator": locator, "signal": "heading"}
            sections = self.result["sections"]
            if len(sections) < 120 and (not sections or sections[-1] != section):
                sections.append(section)
            if size:
                self.heading_sizes[size] += 1
            if ":" not in text:
                return
        caption = _caption(text)
        if caption:
            kind, typ = caption
            self.visuals[kind + "_captions"] += 1
            if typ not in ("unknown", "table") and typ not in self.visuals["types"]:
                self.visuals["types"].append(typ)
            if len(self.visuals["examples"]) < 60:
                pos = _nearest(*interval, targets[kind], distance)
                if pos != "unknown":
                    self.positions[kind].add(pos)
                self.visuals["examples"].append({"kind": kind, "type": typ, "locator": locator,
                                                 "function": self.section, "position": pos})
        elif self.section not in ("references", "appendix") and letters >= 6:
            if len(self.moves) < 240:
                for hit in MOVES.finditer(text[:4096]):
                    entry = {"move": hit.lastgroup, "locator": locator, "section": self.section}
                    if not self.moves or self.moves[-1] != entry:
                        self.moves.append(entry)
                    if len(self.moves) >= 240:
                        break
            if letters < 20:
                return
            self.prose += letters
            if size:
                self.body_sizes[size] += letters

    def finish(self):
        out, layout, visuals = self.result, self.layout, self.visuals
        if out["text_chars"]:
            out["text_sha256"] = self.digest.hexdigest()
        if self.letters:
            zh, en = self.chinese / self.letters, self.latin / self.letters
            out["language"] = ("ja" if self.kana >= 10 and self.kana / self.letters > .06 else
                               "mixed" if min(zh, en) > .15 else
                               "zh" if zh > .5 else "en" if en > .5 else "other")
        if self.letters < 300:
            out["reasons"].append("too_little_text")
        elif self.prose < 160:
            out["reasons"].append("insufficient_prose")
        if not out["sections"]:
            self.warn("no_recognized_headings")
        layout["body_pt"] = _mode(self.body_sizes)
        layout["heading_pt"] = _mode(self.heading_sizes)
        for kind, positions in self.positions.items():
            if positions:
                visuals[kind + "_position"] = "mixed" if len(positions) > 1 else next(iter(positions))
        pages = len(out["sampled_pages"])
        figures = max(visuals["images"], visuals["figure_captions"])
        if pages:
            layout["chars_per_page"] = round(out["text_chars"] / pages, 1)
            visuals["figures_per_page"] = round(figures / pages, 2)
        units = pages or max(1, out["text_chars"] / 1500)
        if out["text_chars"] or figures or visuals["tables"]:
            layout["style"] = ("visual_led" if (visuals["image_area_ratio"] or 0) > .30 or figures / units >= 1.5
                               else "tabular" if visuals["tables"] / units >= .6 and visuals["tables"] > figures
                               else "illustrated" if figures / units >= .10 else "text_led")
        out["usable"] = not out["reasons"]
        return out


def _sample(pages):
    if pages <= MAX_PAGES:
        return list(range(pages))
    # Keep the introduction and back matter, with an even sample of the middle.
    return [*range(10), *(10 + int(i * (pages - 16) / (MAX_PAGES - 16))
                         for i in range(MAX_PAGES - 16)), *range(pages - 6, pages)]


def _pdf(path, stats):
    import pymupdf as fitz
    from PIL import Image, ImageDraw
    out, visual = stats.result, stats.visuals
    gaps, columns, free, covered, scans = {s: [] for s in SIDES}, Counter(), [], [], 0
    with fitz.open(str(path), filetype="pdf") as doc:
        if not doc.is_pdf or doc.needs_pass:
            out["reasons"].append("locked_or_invalid_pdf")
            return
        out["pages"] = len(doc)
        indices = _sample(len(doc))
        if len(doc) > MAX_PAGES:
            stats.warn("sampled_pages_only")
        previous = -1
        for idx in indices:
            if idx > previous + 1:
                stats.section = None
            previous = idx
            page = doc[idx]
            width, height = page.cropbox.width, page.cropbox.height
            if not (width and height):
                continue
            out["sampled_pages"].append(idx + 1)
            # Occupancy, not pixel colour. Do not render pages or decode embedded image bytes.
            grid = Image.new("1", (160, 200))
            draw = ImageDraw.Draw(grid)

            def mark(box):
                x, y, r, b = box
                if r > x and b > y:
                    draw.rectangle((160*x/width, 200*y/height, 160*r/width, 200*b/height), fill=1)

            images = []
            for item in page.get_image_info()[:512]:
                x, y, r, b = item["bbox"]
                if (r-x)*(b-y) > .004 * width * height:
                    images.append((y, b))
                    mark(item["bbox"])
            visual["images"] += len(images)
            covered.append(1 - grid.histogram()[0] / 32000)
            lines, rows, content = [], Counter(), []
            before = out["text_chars"]
            flags = fitz.TEXTFLAGS_DICT & ~fitz.TEXT_PRESERVE_IMAGES
            blocks = page.get_text("dict", flags=flags, sort=True)["blocks"]
            for block in blocks:
                if len(lines) >= 1200:
                    stats.warn("dense_page_truncated")
                    break
                for line in block.get("lines", [])[:1200 - len(lines)]:
                    spans = line["spans"]
                    text = "".join(s["text"] for s in spans)[:2048].strip()
                    if not text:
                        continue
                    main = max(spans, key=lambda s: len(s["text"]))
                    size = round(main["size"] * 2) / 2
                    box = x, y, r, b = line["bbox"]
                    # Repeated values in a right-hand table column and code are rarely headings.
                    allow_heading = not (main["flags"] & 8) and (x < .60*width or bool(main["flags"] & 16))
                    lines.append((text, size, y, b, allow_heading))
                    mark(box)
                    if r-x < .45*width:
                        rows[round(y/4)] += 1
                    if len(text) >= 18 and y > .045*height and b < .96*height:
                        content.append(box)
            table_rows = [(row*4, row*4+10) for row, count in rows.items() if count >= 3]
            # An image-only table can be anchored by a table caption in the absence of a figure.
            if images and not any(re.match(r"^\s*[\[【]?(?:Fig|图|図)", t, re.I) for t, *_ in lines):
                table_rows.extend(images)
            targets = {"figure": images, "table": table_rows}
            for text, size, y, b, allow_heading in lines:
                stats.observe(text, f"p.{idx + 1}", size, targets, (y, b), 45, allow_heading)
            free.append(grid.histogram()[0] / 32000)
            if covered[-1] > .5 and out["text_chars"] - before < 100:
                scans += 1
            if len(content) >= 4:
                left, top, right, bottom = zip(*content)
                for side, gap in zip(SIDES, (min(top), width-max(right), height-max(bottom), min(left))):
                    gaps[side].append(max(0, gap) * 25.4 / 72)
                a, b = sum(r < .52*width for r in right), sum(x > .48*width for x in left)
                columns[2 if min(a, b) >= .24*len(content) and a+b > .8*len(content) else 1] += 1
    stats.layout["margins_mm"] = {s: _middle(vals) for s, vals in gaps.items()}
    stats.layout["columns"] = _mode(columns)
    visual["tables"] = visual["table_captions"]
    if covered:
        stats.layout["whitespace_ratio"] = round(sum(free) / len(free), 3)
        visual["image_area_ratio"] = round(sum(covered) / len(covered), 3)
    if scans and scans > len(covered) / 2:
        out["reasons"].append("likely_scanned")
    elif scans:
        stats.warn("image_only_pages")
    stats.warn("estimated_pdf_layout_excludes_vector_art")
    stats.warn("pdf_tables_counted_by_caption")


def _number(node, attr="val"):
    raw = node.get(W + attr) if node is not None else None
    return int(raw) if raw and raw.isdigit() and len(raw) < 9 else None


def _docx(path, stats):
    with ZipFile(path) as z:
        for name in ("word/document.xml", "word/styles.xml"):
            if name in z.namelist() and z.getinfo(name).file_size > MAX_XML:
                stats.result["reasons"].append("xml_too_large")
                return
        root = load_part(z, "word/document.xml")
        styles = load_part(z, "word/styles.xml") if "word/styles.xml" in z.namelist() else None
    body = root.find(W + "body")
    sizes, bases = {}, {}
    if styles is not None:
        sizes[""] = _number(styles.find(f"{W}docDefaults/{W}rPrDefault/{W}rPr/{W}sz"))
        for style in styles.iter(W + "style"):
            key = style.get(W + "styleId")
            sizes[key] = _number(style.find(f"{W}rPr/{W}sz"))
            base = style.find(W + "basedOn")
            if base is not None:
                bases[key] = base.get(W + "val")
    sects = list(body.iter(W + "sectPr"))
    if sects:
        if len(sects) > 1:
            stats.warn("docx_last_section_margins")
        margin = sects[-1].find(W + "pgMar")
        for side in SIDES:
            twips = _number(margin, side)
            if twips is not None:
                stats.layout["margins_mm"][side] = round(twips * 25.4 / 1440, 1)
        stats.layout["columns"] = _number(sects[-1].find(W + "cols"), "num") or 1
    targets, lines = {"figure": [], "table": []}, []
    count = 0
    for i, node in enumerate(body):
        if count >= MAX_PARAGRAPHS:
            stats.warn("sampled_paragraphs_only")
            break
        if node.tag == W + "tbl":
            targets["table"].append((i, i))
            count += sum(1 for _ in node.iter(W + "p"))
            continue
        if node.tag != W + "p":
            continue
        count += 1
        targets["figure"].extend((i, i) for _ in node.iter(W + "drawing", W + "pict"))
        text = paragraph_text(node).strip()
        if not text:
            continue
        style = node.find(f"{W}pPr/{W}pStyle")
        name = style.get(W + "val", "") if style is not None else "Normal"
        if name.lower().startswith("toc"):
            continue
        size = _number(node.find(f"{W}r/{W}rPr/{W}sz"))
        for _ in range(8):
            size = size or sizes.get(name)
            if size or not name:
                break
            name = bases.get(name, "")
        size = size or sizes.get("")
        lines.append((i, text[:8192], f"paragraph:{count}", size / 2 if size else None))
    for i, text, locator, size in lines:
        stats.observe(text, locator, size, targets, (i, i), 2)
    stats.visuals["images"] = len(targets["figure"])
    stats.visuals["tables"] = len(targets["table"])
    stats.warn("docx_pagination_unknown")
    if targets["table"]:
        stats.warn("docx_table_cells_excluded_from_prose")
    if targets["figure"] and stats.letters < 100:
        stats.result["reasons"].append("possible_image_only_docx")


def profile(path: Path) -> dict:
    """Return non-verbatim evidence from sampled content, with no network or OCR."""
    path = Path(path)
    fmt = path.suffix.lower().lstrip(".")
    stats = _Profile(fmt if fmt in ("docx", "pdf") else "unknown")
    if fmt not in ("pdf", "docx"):
        stats.result["reasons"].append("unsupported_format")
        return stats.result
    try:
        (_pdf if fmt == "pdf" else _docx)(path, stats)
    except Exception:
        # Library exceptions may contain local filenames and snippets. Fail closed.
        stats = _Profile(fmt)
        stats.result["reasons"].append("unreadable_" + fmt)
        return stats.result
    return stats.finish()
