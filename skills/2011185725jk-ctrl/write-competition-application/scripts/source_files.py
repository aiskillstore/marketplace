"""Find public competition document links. A link is a lead, not proof of its contents."""
from __future__ import annotations

from collections import deque
import re
import unicodedata
from urllib.parse import unquote, urljoin, urlsplit

from lxml import etree, html

from material_download import _hostname, _public_url, fetch_bytes


# Match text on the link and filename before considering the nearest heading.
# Never propagate an award from a different link or from the entire page body.
TEMPLATE = re.compile(
    r"\btemplates?\b|\b(?:entry|application|registration|submission|proposal) forms?\b|"
    r"模[版板]|样表|申[报請请][书書表]|报名表|参赛表|応募用紙|申込書|제출 양식|"
    r"\b(?:plantillas?|formul[aá]rios?|formulaire|modèle de candidature|vorlage|anmeldeformular)\b|"
    r"نموذج التقديم|استمارة التقديم|шаблон"
)
AWARD = re.compile(
    r"\b(?:winn(?:ing|ers?)|champions?|runners? up|finalists?|laureates?|award winning|"
    r"(?:first|second|third|[123](?:st|nd|rd)) (?:place|prize)|grand prize|"
    r"ganador\w*|premiad\w*|vencedor\w*|lauréat\w*|primée?s?|preisträger\w*)\b|"
    r"[获獲][奖獎]|得奖|[特一二三]等奖|[金银铜大]奖|冠军|优胜|受賞|入賞|수상작|الفائز"
)
WORK = re.compile(
    r"\b(?:solutions?|papers?|reports?|submissions?|projects?|works?|entr(?:ies|y)|proposals?|essays?|"
    r"stories|poems?|trabajos?|obras?|proyectos?|projetos?|projets?|œuvres?|arbeiten)\b|"
    r"作品|论文|報告|报告|全文|计划书|方案|设计书|論文|提案|受賞作|수상작|مشروع"
)
EXCLUDE = re.compile(
    r"\b(?:lists?|rankings?|announcements?|results?|shortlist|roster|certificates?|press releases?|"
    r"(?:winning|finalist) teams|team names|awardees|names of winners|winner names|"
    r"scoreboard|summary|abstracts?|bios?|flyer|guidelines?|instructions?|rules?|criteria|rubric|"
    r"checklist|handbook|program(?:me)?|regulations?|schedule|faq|news|lista|palmarès|résumé)\b|"
    r"名单|名單|列表|公示|公告|获奖情况|通报|获奖结果|获奖统计|简报|新闻|证书|摘要|简介|汇总表|"
    r"通知|章程|比赛规则|评分标准|人员名录|获奖团队|获奖人员|获奖者|名簿|一覧|명단|قائمة"
)
ARCHIVE = re.compile(
    r"\b(?:archives?|previous editions|past (?:contests|years|editions)|year at a glance|"
    r"archives de concours|archivo|arquivos?)\b|历[届年]|往届|往期|過去|역대"
)
FILE = re.compile(r"\.(?:pdf|docx|xlsx|pptx)$", re.I)
YEAR = re.compile(r"(?<!\d)(?:19|20)\d{2}(?!\d)")
TOP = re.compile(r"\b(?:champion|first (?:place|prize)|1st (?:place|prize)|grand prize)\b|特等奖|一等奖|冠军")
BADGE = re.compile(
    r"\b(?:champion|runner up|finalist|(?:first|second|third|[123](?:st|nd|rd)) (?:place|prize)|"
    r"grand prize|winner)\b|[特一二三]等奖|[金银铜大]奖|冠军"
)


def _text(value):
    return " ".join(value.split())


def _words(value):
    return re.sub(r"[\s._/–—-]+", " ", unicodedata.normalize("NFKC", value).casefold())


def _role(label, heading, prefix):
    if EXCLUDE.search(label):
        return None
    if AWARD.search(label) and WORK.search(label):
        return "winner"
    if AWARD.search(prefix) and WORK.search(prefix) and not EXCLUDE.search(prefix):
        return "winner"
    if TEMPLATE.search(label) or (TEMPLATE.search(prefix) and not EXCLUDE.search(prefix)):
        return "template"
    # A document called “winners.pdf” alone is more likely a roster.
    if not EXCLUDE.search(heading):
        if AWARD.search(heading) and WORK.search(label):
            return "winner"
        if AWARD.search(heading) and WORK.search(heading) and BADGE.search(label):
            return "winner"
        if TEMPLATE.search(heading) and re.search(r"\b(?:word|excel|powerpoint)\b|申报|参赛", label):
            return "template"
    return None


def _child_priority(label):
    if EXCLUDE.search(label):
        return None
    if TEMPLATE.search(label) or (AWARD.search(label) and WORK.search(label)):
        return 0
    if ARCHIVE.search(label) or re.search(r"\b(?:previous|past) winners\b", label):
        return 1
    return None


def _parse(data, page, hosts):
    if not data.strip() or data.startswith((b"%PDF-", b"PK\x03\x04")):
        raise ValueError("Expected a public HTML landing page, not an empty response or file")
    try:
        data.decode("utf-8")
        encoding = "utf-8"
    except UnicodeDecodeError:
        encoding = None  # lxml reads declared legacy charsets, e.g. GBK.
    tree = html.document_fromstring(data, parser=html.HTMLParser(no_network=True, encoding=encoding))
    for node in tree.xpath("//script|//style|//template|//noscript|//*[@hidden]"):
        if node.getparent() is not None:
            node.drop_tree()

    title = _text(tree.xpath("string(//h1[normalize-space(.)])") or tree.xpath("string(//title)"))[:180]
    heading = ""
    results, links = {}, {}
    # Read headings and links in document order rather than O(n²) preceding-axis lookups.
    for node in tree.iter("h1", "h2", "h3", "h4", "a"):
        if node.tag != "a":
            heading = _text(node.text_content())[:180]
            continue
        href = (node.get("href") or "").strip()
        if not href or href.startswith("#") or len(href) > 2048:
            continue
        try:
            target = _public_url(urljoin(page, href.replace(" ", "%20")), hosts)
        except ValueError:
            continue  # External domains, signed URLs, malformed links and unsupported schemes.
        if target == page:
            continue
        path = unquote(urlsplit(target).path)
        filename = path.rsplit("/", 1)[-1]
        label = _text(_text(node.text_content()) or node.get("aria-label") or node.get("title")
                      or node.xpath("string(.//img/@alt)"))[:220]
        hint = _words(label + " " + (node.get("download") or "") + " " + filename)
        # Some universities serve attachments through a fixed URL without a suffix.
        attachment = (path.lower().endswith(("/download.jsp", "/download.php", "/download"))
                      or "download" in node.attrib)
        if not FILE.search(path) and not (attachment and (FILE.search(label) or FILE.search(node.get("download", "")))):
            if re.search(r"\.[^./]+$", filename) and not re.search(r"\.(?:html?|php|aspx?)$", filename, re.I):
                continue
            priority = _child_priority(_words(label + " " + path.rstrip("/").rsplit("/", 1)[-1]))
            if priority is not None:
                links.setdefault(target, priority)
            continue

        section = " · ".join(dict.fromkeys(filter(None, [title, heading])))
        # Award announcements sometimes link only the paper's title. Use the
        # immediate introductory phrase, never the text of a sibling link.
        previous = node.getprevious()
        prefix = _text((previous.tail if previous is not None else node.getparent().text) or "")
        prefix = re.split(r"[.?!。！？；;]", prefix)[-1].strip()[-100:]
        role = _role(hint, _words(section), _words(prefix))
        if not role:
            continue
        intro = prefix if (AWARD if role == "winner" else TEMPLATE).search(_words(prefix)) else ""
        record = {"role": role, "page": page, "url": target, "title": label or filename,
                  "context": " · ".join(dict.fromkeys(filter(None, [section, intro, label or filename])))}
        # Publication dates in a paper's title need not match the award year.
        for source in (heading, title, label, filename) if role == "winner" else (label, filename, heading, title):
            years = set(YEAR.findall(source))
            if years:
                if len(years) == 1:
                    record["year"] = years.pop()
                break
        results.setdefault(target, record)
        if len(results) >= 100:
            break
    documents = list(results.values())
    # Promote explicitly ranked first prizes among works. Keep template slots
    # intact, and retain the page's order for equally ranked items.
    winners = sorted((d for d in documents if d["role"] == "winner"),
                     key=lambda d: not TOP.search(_words(d["title"])))
    ranked = iter(winners)
    return [next(ranked) if d["role"] == "winner" else d for d in documents], sorted(links, key=links.get)[:8]


def parse_page(data: bytes, url: str) -> tuple[list[dict], list[str]]:
    """Parse without network access. A standalone page authorizes only its own hostname."""
    hosts = {_hostname(urlsplit(url).hostname or "")}
    return _parse(data, _public_url(url, hosts), hosts)


def discover(pages: list[str], hosts: set[str], max_pages: int = 6) -> tuple[list[dict], list[dict]]:
    """Read explicit landing pages first. Follow a small number of relevant public links."""
    if type(max_pages) is not int or max_pages < 1:
        raise ValueError("max_pages must be a positive integer")
    allowed = {_hostname(host) for host in hosts}
    queue = deque((url, 0) for url in pages)
    results, issues, seen = {}, [], set()
    budget = min(max_pages, 12)
    while queue and budget:
        url, depth = queue.popleft()
        try:
            url = _public_url(url, allowed)
            if url in seen:
                continue
            seen.add(url)
            budget -= 1
            data, page = fetch_bytes(url, allowed, max_bytes=3_000_000)
            page = _public_url(page, allowed)
            seen.add(page)
            documents, children = _parse(data, page, allowed)
        except (OSError, ValueError, etree.LxmlError) as exc:
            issues.append({"stage": "discovery", "reason": str(exc)[:250]})
            continue
        for item in documents:
            results.setdefault(item["url"], item)
        if not documents and depth < 2:
            queue.extend((child, depth + 1) for child in children if child not in seen)
    return list(results.values()), issues
