"""Look up competitions offline, or inspect explicitly selected public organizer pages."""
from __future__ import annotations

import argparse
import hashlib
import ipaddress
import json
from datetime import datetime, timezone
from pathlib import Path
import re
import socket
import unicodedata
from urllib.parse import unquote, urljoin, urlsplit, urldefrag
from urllib.request import HTTPRedirectHandler, Request, build_opener, getproxies

from lxml import html

CATALOG = Path(__file__).resolve().parents[1] / "references" / "competition-sources.json"
USER_AGENT = "CompetitionApplication/7.0 (https://github.com/2011185725jk-ctrl/write-competition-application)"
# Search hints, not translations of any binding provisions.
TERMS = {
    "en": ("rules judging criteria", "brief submission template", "past winners archive"),
    "zh": ("章程 评分标准", "赛题 提交模板", "历届 获奖作品"),
    "es": ("bases criterios de evaluación", "convocatoria formulario", "ganadores ediciones anteriores"),
    "pt": ("regulamento critérios de avaliação", "edital inscrição", "vencedores edições anteriores"),
    "fr": ("règlement critères du jury", "dossier de candidature", "palmarès archives"),
    "de": ("Teilnahmebedingungen Bewertung", "Ausschreibung Anmeldung", "Preisträger Archiv"),
    "ja": ("応募規定 審査基準", "募集要項 応募用紙", "過去の受賞作品"),
    "ko": ("규정 심사 기준", "공모 요강 제출 양식", "역대 수상작"),
    "ar": ("شروط المسابقة معايير التحكيم", "استمارة التقديم", "الفائزون الدورات السابقة"),
    "it": ("regolamento criteri di valutazione", "bando modulistica", "vincitori archivio"),
    "ru": ("правила критерии оценки", "задания заявка", "победители архив"),
    "hi": ("नियम मूल्यांकन मानदंड", "आवेदन पत्र", "पिछले विजेता"),
    "id": ("peraturan kriteria penilaian", "panduan pendaftaran", "pemenang sebelumnya"),
    "tr": ("şartname değerlendirme", "başvuru formu", "geçmiş kazananlar"),
}
PATTERNS = {
    "rules": r"\brules?\b|judging|rubric|regulation|guidelines|eligibility|criteria|terms and conditions|评分|评审|章程|规程|规则|办法|規定|審査|規約|심사|규정|règlement|bases\b|reglamento|regulamento|teilnahmebedingungen|شروط|تحكيم|правила|regolamento|नियम|şartname",
    "data": r"dataset|data set|data files|training data|sample submission|数据|データ|데이터|données|datos|dados|datensatz|بيانات",
    "examples": r"winner|laureate|finalist|showcase|gallery|winning|honou?r roll|awarded|获奖|優勝|受賞|入賞|수상|palmarès|ganador|vencedor|preisträger|فائز|vincitori|победител",
    "archive": r"archive|past (?:problems|papers|editions|contests)|results\b|赛果|成绩|provas|gabarito|resultados|previous|往届|历届|真题|過去|역대|anteriores|archiv|архив",
    "brief": r"brief|manual|problem|\bformat\b|template|handbook|specification|赛题|题目|附件|模板|手册|命题|募集要項|課題|요강|cahier|edital|convocatoria|bando|ausschreibung",
    "entry": r"register|apply|registration|deadlines?|how to enter|submission|报名|截止|参赛|応募|신청|inscri|candidature|anmeldung|التقديم|заявка",
}
KINDS = set(PATTERNS) | {"directory", "document", "page"}


def normalized(s):
    return "".join(c for c in unicodedata.normalize("NFKD", s).casefold() if c.isalnum())


def lookup(entries, event, family=None):
    key = normalized(event)
    matches, exact = [], []
    for entry in entries:
        if family and entry["family"] != family:
            continue
        names = [normalized(n) for n in [entry["name"], *entry["aliases"]]]
        if key and key in names:
            exact.append(entry)
        elif not event or (len(key) >= 2 and any(key in n for n in names)):
            matches.append(entry)
    return exact or matches


def search_hints(name, edition, languages, domain=""):
    result = []
    for language in dict.fromkeys(languages):
        terms = TERMS.get(language.lower().split("-")[0])
        if terms:
            for i, hint in enumerate(terms):
                parts = [f"site:{domain}" if domain else "", f'"{name}"', edition if i < 2 else "", hint]
                result.append({"language": language, "query": " ".join(p for p in parts if p)})
    return result


def event_name(entry, language, requested):
    """Use an available local name instead of quoting a Chinese nickname in an English search."""
    name = entry["name"]
    base = language.lower().split("-")[0]
    if base == "en" and " / " in name:
        choices = name.split(" / ")
        return choices[-1] if requested.upper() == "ICM" else choices[0]
    script = {"zh":r"[\u4e00-\u9fff]", "ja":r"[\u3040-\u30ff]", "ar":r"[\u0600-\u06ff]"}.get(base)
    names = [name, *entry["aliases"]]
    if script:
        choices = [option for option in names if re.search(script,option)]
        return max(choices, key=len, default=name)
    if base == "en" and not re.search("[a-zA-Z]", name):
        options = [item for item in names if item.isascii() and re.search("[a-zA-Z]",item)]
        return max(options, key=len, default=name)
    return name


def safe_url(url):
    try:
        p = urlsplit(url)
        return (p.scheme == "https" and p.hostname and not p.username and not p.password
                and p.port in (443, None) and not re.search(r"[\s\\\x00-\x1f]", url)
                and not re.search(r"(?i)[?&](token|access_token|sig|signature|key|x-amz-signature)=", url))
    except ValueError:
        return False


def check_public(url):
    if not safe_url(url):
        raise ValueError("Expected a public HTTPS URL without tokens or credentials")
    host = urlsplit(url).hostname
    # A configured HTTPS proxy resolves its own origin hosts. Only trust exact
    # organizer domains shipped in this skill in that case, never arbitrary inputs.
    if getproxies().get("https"):
        directory = json.loads(CATALOG.read_text(encoding="utf-8"))
        hosts = {urlsplit(r["url"]).hostname for event in directory
                 for r in [event, *event["resources"]]}
        if host in hosts:
            return
    addresses = socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)
    if not addresses or any(not ipaddress.ip_address(item[4][0]).is_global for item in addresses):
        raise ValueError("Non-public host")


class OrganizerRedirects(HTTPRedirectHandler):
    max_redirections = 3

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        check_public(newurl)
        if urlsplit(newurl).hostname != urlsplit(req.full_url).hostname:
            raise ValueError(f"Confirm the new organizer domain first: {urlsplit(newurl).hostname}")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def classify(text):
    for kind, pattern in PATTERNS.items():
        if re.search(pattern, text, flags=re.I):
            return kind
    return ""


def parse_links(data, base, charset=None):
    parser = html.HTMLParser(encoding=charset, no_network=True, recover=True)
    root = html.fromstring(data, parser=parser)
    title = " ".join(root.xpath("string(//title)").split()) or urlsplit(base).hostname
    records = {base: {"page": base, "kind": classify(title) or "page", "title": title,
                      "access": "html_opened"}}
    for element in root.xpath("//a[@href]"):
        href = element.get("href").strip()
        if not href or href.startswith("#"):
            continue
        try:
            url = urldefrag(urljoin(base, href))[0]
            if not safe_url(url) or url in records:
                continue
            name = unquote(urlsplit(url).path.rsplit("/", 1)[-1])
        except ValueError:
            continue
        label = " ".join(element.text_content().split()) or element.get("aria-label") or element.get("title") or name
        kind = classify(label) or classify(name)
        if not kind and not re.search(r"\.(?:pdf|docx?|xlsx?|zip|csv|odt|pptx?)$", name, re.I):
            continue
        records[url] = {"page": url, "title": label[:350], "kind": kind or "document",
                        "parent": base, "access": "link_only",
                        "external": urlsplit(url).hostname != urlsplit(base).hostname}
        if len(records) >= 201:
            break
    return list(records.values())


def inspect_page(url, folder=None):
    # No crawling or auto-following links from a page. Only inspect explicit inputs.
    check_public(url)
    request = Request(url, headers={"User-Agent": USER_AGENT, "Accept": "text/html,application/pdf"})
    with build_opener(OrganizerRedirects()).open(request, timeout=18) as response:
        final = response.geturl()
        content_type = response.headers.get_content_type()
        charset = response.headers.get_content_charset()
        data = response.read(20_000_001)
    if len(data) > 20_000_000:
        raise ValueError("Response over 20 MB")
    if data.startswith(b"%PDF-"):
        import pymupdf
        digest = hashlib.sha256(data).hexdigest()
        with pymupdf.open(stream=data, filetype="pdf") as pdf:
            if pdf.needs_pass or not pdf.page_count:
                raise ValueError("Locked or empty PDF")
            title = (pdf.metadata or {}).get("title") or unquote(urlsplit(final).path.rsplit("/", 1)[-1])
            item = {"title": title, "page": final, "kind": classify(title) or "document",
                    "access": "pdf_opened", "pages": pdf.page_count, "sha256": digest}
        if folder is not None:
            folder.mkdir(parents=True, exist_ok=True)
            target = folder / f"{digest}.pdf"
            if not target.exists():
                with target.open("xb") as stream:
                    stream.write(data)
            elif hashlib.sha256(target.read_bytes()).hexdigest() != digest:
                raise ValueError("Existing file does not match the source")
            item["local_path"] = str(target)
        return [item]
    if content_type not in ("text/html", "application/xhtml+xml") or not data.strip():
        raise ValueError(f"Expected HTML or PDF, received {content_type}")
    if not charset:
        try:
            data.decode("utf-8")
            charset = "utf-8"
        except UnicodeDecodeError:
            pass
    return parse_links(data, final, charset)


def main():
    p = argparse.ArgumentParser(description="Offline contest directory and explicit public organizer pages")
    p.add_argument("--event", default="", help="Event name or alias, e.g. MCM")
    p.add_argument("--family", help="Filter the built-in directory")
    p.add_argument("--edition", default="", help="Search hint only, never a verification")
    p.add_argument("--languages", nargs="+", help="e.g. fr en zh")
    p.add_argument("--page", action="append", default=[], help="Explicit public HTTPS landing page or PDF")
    p.add_argument("--saved-html", type=Path, help="Inspect a saved HTML page offline, with --page as its base URL")
    p.add_argument("--save-pdfs", type=Path, help="Archive explicitly requested public PDFs only")
    p.add_argument("--out", type=Path, required=True)
    args = p.parse_args()
    if args.saved_html and (len(args.page) != 1 or not safe_url(args.page[0])):
        p.error("--saved-html requires exactly one public HTTPS --page as base")
    if args.saved_html and args.out.resolve() == args.saved_html.resolve():
        p.error("Output cannot overwrite input HTML")
    if len(args.page) > 8:
        p.error("Inspect at most eight explicit pages at a time")
    catalog = json.loads(CATALOG.read_text(encoding="utf-8"))
    entries = lookup(catalog, args.event, args.family) if args.event or args.family or not args.page else []
    rows, hints, errors = [], [], []
    for entry in entries:
        links = [{"kind": "directory", "url": entry["url"]}] + entry["resources"]
        for link in links:
            rows.append({"title": entry["name"], "kind": link["kind"], "page": link["url"],
                         "region": entry["region"], "family": entry["family"],
                         "aliases": entry["aliases"], "languages": entry["languages"],
                         "access": "directory", "provider": "directory"})
    if args.event:
        matched = entries[0] if len(entries) == 1 else None
        languages = args.languages or ([*matched["languages"], "en"] if matched else ["en"])
        domain = urlsplit(matched["url"]).hostname if matched else ""
        for lang in dict.fromkeys(languages):
            name = event_name(matched,lang,args.event) if matched else args.event
            hints.extend(search_hints(name,args.edition,[lang],domain))
        if not hints:
            hints = search_hints(args.event,args.edition,["en"],domain)
    for url in dict.fromkeys(args.page):
        try:
            if args.saved_html:
                if args.saved_html.stat().st_size > 20_000_000:
                    raise ValueError("HTML file over 20 MB")
                data = args.saved_html.read_bytes()
                found = parse_links(data, url, "utf-8" if data.decode("utf-8","ignore").encode() == data else None)
                found[0]["access"] = "saved_html"
            else:
                found = inspect_page(url, args.save_pdfs)
            for row in found:
                row["provider"] = "organizer_link"
                rows.append(row)
        except Exception as exc:
            errors.append({"host": urlsplit(url).hostname if safe_url(url) else "(invalid)", "error": str(exc)[:240]})
    for row in rows:
        row["review"] = "pending"
    result = {"created_utc": datetime.now(timezone.utc).isoformat(), "edition_hint": args.edition,
              "directory_matches": len(entries), "queries": hints, "candidates": rows, "errors": errors}
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({"hits": len(rows), "errors": errors, "queries": hints}, ensure_ascii=False))
    return 2 if not rows else (1 if errors else 0)


if __name__ == "__main__":
    raise SystemExit(main())
