"""Read-only structure of a PPTX or pitch PDF already validated by store_file.

Roles and evidence markers are textual cues, never proof of an award or a result.
No titles, free-text excerpts, speaker notes or embedded assets leave the reader.
"""
from collections import Counter
from hashlib import sha256
from pathlib import Path
import posixpath
import re
import unicodedata
from zipfile import BadZipFile, ZipFile

from lxml import etree


ROLES = [
    ("目录", r"目录|提纲|议程|\b(?:agenda|contents)\b"),
    ("实验对比", r"实验结果|效果测试|性能对比|benchmark|comparison"),
    ("问题与需求", r"痛点|困境|问题|背景|现状|需求|挑战|\b(?:problem|challenges?|needs?|background)\b"),
    ("方案与产品", r"解决方案|产品|解决思路|设计方案|工作原理|\b(?:solutions?|products?|how it works)\b"),
    ("技术与创新", r"技术|创新|专利|算法|研发|实现原理|\b(?:technology|innovation|patents?|methods?)\b"),
    ("验证与证据", r"测试|实测|验证|试点|实验|成效|对照|案例|成果|\b(?:validation|results?|tests?|testing|pilot|evidence|traction)\b"),
    ("市场与竞争", r"市场|竞争|竞品|行业|\b(?:markets?|competition|competitors?|industry)\b"),
    ("商业模式", r"商业模式|盈利模式|营销|渠道|\b(?:business model|pricing|go.to.market)\b"),
    ("财务与融资", r"财务|融资|营收|成本|利润|资金|\b(?:financials?|funding|revenue|costs?|investment)\b"),
    ("团队与资源", r"团队|成员|合作伙伴|指导教师|\b(?:team|partners?|advisors?)\b"),
    ("社会价值", r"社会价值|社会效益|公益|环境效益|\b(?:impact|sustainability)\b"),
    ("规划与风险", r"路线图|规划|展望|风险|里程碑|进度|\b(?:roadmap|timeline|risks?|milestones?|next steps)\b"),
    ("结论与致谢", r"结论|致谢|谢谢|感谢|总结|\b(?:conclusions?|thanks?|thank you|questions)\b"),
    ("参考与附录", r"参考文献|附录|\b(?:references|appendix)\b"),
]
EVIDENCE = {
    "实测": r"实测|实验|测试|\b(?:experiment|measured|testing)\b",
    "对照": r"对照|对比|基线|\b(?:baseline|comparison|versus|vs)\b",
    "试点": r"试点|试用|应用案例|\b(?:pilot|case study|field trial)\b",
    "引用": r"来源|参考文献|数据出处|\b(?:sources?|references|doi)\b",
}
# Controlled search vocabulary. Repeated names, account numbers and phrases in the
# source are deliberately excluded even if they are statistically salient.
TOPICS = {
    "人工智能": r"人工智能|机器学习|\b(?:ai|artificial intelligence|machine learning)\b",
    "机器人": r"机器人|机械臂|\brobot(?:s|ics)?\b",
    "农业": r"农业|农田|农作物|\b(?:agricultur\w*|farming)\b",
    "农业机械": r"农业机械|农机|\bagricultural machinery\b",
    "光伏": r"光伏|太阳能|\b(?:solar|photovoltaics?)\b",
    "储能": r"储能|电池|\b(?:energy storage|batteries|battery)\b",
    "制冷": r"制冷|温控|空调|\b(?:cooling|refrigeration)\b",
    "灾害": r"灾害|救灾|应急管理|\bdisasters?\b",
    "洪水": r"洪水|内涝|\bflood(?:s|ing)?\b",
    "老龄化": r"老龄化|养老|\b(?:ageing|aging|elderly)\b",
    "医疗": r"医疗|诊断|康复|\b(?:healthcare|medical|rehabilitation)\b",
    "教育": r"教育|教学|\b(?:education|teaching)\b",
    "旅游": r"旅游|文旅|\btourism\b",
    "交通": r"交通|出行|\b(?:traffic|transportation)\b",
    "环保": r"环保|污染|环境保护|\b(?:pollution|environmental protection)\b",
}
WORD = re.compile(r"[\u3400-\u9fff\u3040-\u30ff]|[^\W_\u3400-\u9fff\u3040-\u30ff]+")


def _pptx(path):
    parser = etree.XMLParser(resolve_entities=False, no_network=True, load_dtd=False)
    with ZipFile(path) as package:
        def part(name):
            if package.getinfo(name).file_size > 32_000_000:
                raise ValueError("Oversized slide XML")
            root = etree.fromstring(package.read(name), parser)
            if root.getroottree().docinfo.doctype:
                raise ValueError("Unexpected DTD")
            return root

        order = part("ppt/presentation.xml").findall("{*}sldIdLst/{*}sldId")
        rels = {}
        for rel in part("ppt/_rels/presentation.xml.rels"):
            if not rel.get("Type", "").endswith("/slide"):
                continue
            key, target = rel.get("Id"), rel.get("Target", "")
            name = posixpath.normpath(posixpath.join("/ppt", target)).lstrip("/")
            if (not key or key in rels or rel.get("TargetMode", "Internal") != "Internal"
                    or not re.fullmatch(r"ppt/slides/[^/\\]+\.xml", name)):
                raise ValueError("Ambiguous slide target")
            rels[key] = name
        seen = set()
        for item in order:
            key, = [v for k, v in item.attrib.items() if k.endswith("}id")]
            name = rels[key]
            if name in seen:
                raise ValueError("Duplicate slide reference")
            seen.add(name)
            slide = part(name)
            tree = slide.find("{*}cSld/{*}spTree")
            if tree is None:
                raise ValueError("Missing slide content")
            # Runs in one paragraph may split a word just to change its colour.
            lines = ["".join(t.text or "" for t in p.iter("{*}t")) for p in tree.iter("{*}p")]
            yield ("\n".join(lines), len(tree.findall(".//{*}pic")),
                   len(tree.findall(".//{*}chart")), len(tree.findall(".//{*}tbl")),
                   slide.get("show", "1").lower() in {"0", "false", "off"})


def _pdf(path):
    import pymupdf
    with pymupdf.open(path) as doc:
        if doc.needs_pass or not doc.is_pdf or doc.is_repaired:
            raise ValueError("Invalid deck PDF")
        for page in doc:
            # PDF has no native slide chart or table objects. Zero is a lower bound.
            yield page.get_text("text", sort=True), len(page.get_image_info()), 0, 0, False


def _role(text, first, words):
    if not words:
        return "待人工核验"
    if first and (words <= 30 or "答辩人" in text[:80]):
        return "封面"
    for part in (text.split("\n", 1)[0][:100], text[:450]):
        for label, pattern in ROLES:
            if re.search(pattern, part):
                return label
    return "内容说明"


def profile_deck(path: Path) -> dict:
    """Profile visible pages in presentation order. Words count CJK units and word runs."""
    path = Path(path)
    fmt = path.suffix.lower().lstrip(".")
    out = dict(format=fmt, usable=False, reasons=[], warnings=[], slides=0,
               text_sha256="", terms=[], outline=[], review_slides=[])
    if fmt not in ("pdf", "pptx"):
        out["reasons"].append("unsupported_format")
        return out
    digest = sha256()
    topics = Counter()
    visible = readable = total = 0
    outline, review = [], []
    try:
        pages = _pdf(path) if fmt == "pdf" else _pptx(path)
        for number, (raw, images, charts, tables, hidden) in enumerate(pages, 1):
            text = unicodedata.normalize("NFKC", raw).casefold().strip()
            words = len(WORD.findall(text))
            evidence = [k for k, pat in EVIDENCE.items() if re.search(pat, text)]
            if charts or tables:
                evidence.append("图表")
            outline.append(dict(slide=number, role=_role(text, not visible, words),
                                images=images, charts=charts, tables=tables, words=words,
                                hidden=hidden, evidence=evidence, charts_known=fmt == "pptx"))
            if hidden:
                continue
            visible += 1
            total += words
            clean = " ".join(text.split())
            digest.update(clean.encode() + b"\x00")
            if sum(c.isalpha() for c in text) < 4 or (words < 4 and images):
                review.append(number)
            else:
                readable += 1
                topics.update(k for k, pat in TOPICS.items() if re.search(pat, text))
    except (ValueError, OSError, RuntimeError, KeyError, BadZipFile, etree.XMLSyntaxError):
        out["reasons"].append("unreadable_" + fmt)
        return out
    out.update(slides=len(outline), outline=outline, review_slides=review,
               text_sha256=digest.hexdigest() if total else "",
               terms=sorted(k for k, pages in topics.items() if pages >= 2))
    if visible < 2:
        out["reasons"].append("too_few_slides")
    if readable < 2 or total < 12:
        out["reasons"].append("too_little_text")
    if review and len(review) * 2 >= visible:
        out["reasons"].append("likely_scanned")
    if review:
        out["warnings"].append("manual_visual_review")
    if fmt == "pdf":
        out["warnings"].append("pdf_charts_and_tables_unknown")
    out["usable"] = not out["reasons"]
    return out
