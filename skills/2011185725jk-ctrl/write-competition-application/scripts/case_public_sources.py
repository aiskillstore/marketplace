"""Discover public attachments without executing scripts, opening logins or trusting prizes."""
from __future__ import annotations

from hashlib import sha256
import json
import re
from urllib.parse import quote, unquote, urljoin, urlsplit

from lxml import etree, html

from acquire_materials import safe_page
from auto_illustrate import strings
from material_download import fetch_bytes, _public_url

TYPES = re.compile(r"\.(?:pptx|docx|pdf)$", re.I)
EXCLUDE = re.compile(r"征集|模板|空表|空白|章程|名单|通知|指南|评分表|规则|报名表|简章|身份证|通讯录|联系方式|证书|报名信息|汇总表|template|rubric|rules|guidelines|registration|certificate", re.I)
PRIORITY = re.compile(r"答辩|申报书|计划书|商业计划|路演|项目书|申请书|项目作品|报告|论文|展示|作品|PPT|report|slides?|proposal|business.plan|pitch|presentation", re.I)
DIGEST = re.compile("[0-9a-f]{40}")
LIMIT = 25_000_000


def include_terms(group):
    return [s.strip().casefold() for s in strings(group.get("include")) if s.strip()]


def wanted(label, include):
    if include:
        folded = label.casefold()
        return any(s in folded for s in include)
    return bool(PRIORITY.search(label))


def candidate(group, page, url, name, provider):
    """Construct only a pending item, ignoring any imported verification flags."""
    if not safe_page(page) or not safe_page(url) or EXCLUDE.search(name):
        return None
    if not isinstance(group.get("event"), str) or not group["event"].strip():
        raise ValueError("Specify the competition for discovery")
    fields = {k: group[k] for k in ("event", "family", "country", "track", "year", "school") if group.get(k)}
    return {**fields, "key": "public-" + sha256(url.encode()).hexdigest()[:24],
            "kind": "unknown", "title": " ".join(name.split())[:200], "provider": provider,
            "page": page, "url": url, "file_hosts": [urlsplit(url).hostname],
            "material": "deck" if urlsplit(url).path.lower().endswith(".pptx") else "candidate"}


def github_files(group):
    name = group["repo"]
    if not isinstance(name, str) or not re.fullmatch(r"[a-zA-Z0-9][a-zA-Z0-9-]{0,38}/[A-Za-z0-9_.-]{1,100}", name) or name.endswith(("/.", "/..")):
        raise ValueError("Use owner/repository")
    def api(suffix):
        data, _ = fetch_bytes(f"https://api.github.com/repos/{name}/{suffix}", {"api.github.com"},
                              max_bytes=5_000_000)
        obj = json.loads(data)
        if not isinstance(obj, dict):
            raise ValueError("Invalid GitHub response")
        return obj
    commit = group.get("commit") or api("commits/HEAD")["sha"]
    if not DIGEST.fullmatch(commit):
        raise ValueError("Expected a full commit id")
    tree = api("git/trees/" + commit + "?recursive=1")
    if tree.get("truncated"):
        raise ValueError("GitHub tree truncated. Specify direct files from the team instead.")
    include = include_terms(group)
    for item in tree["tree"]:
        path = item["path"]
        if (item["type"] != "blob" or item.get("mode") not in {"100644", "100755"}
                or not 0 < item.get("size", 0) <= LIMIT or not TYPES.search(path)
                or EXCLUDE.search(path) or "\\" in path or any(s in {"", ".", ".."} for s in path.split("/"))):
            continue
        if not wanted(path, include):
            continue
        path_url = commit + "/" + quote(path)
        row = candidate(group, f"https://github.com/{name}/blob/{path_url}",
                        f"https://raw.githubusercontent.com/{name}/{path_url}", path.rsplit("/", 1)[-1], "github")
        if row:
            yield row


def attachments(group):
    """Ordinary public links only. A visible preview or QR code is not an attachment."""
    page, provider = safe_page(group["page"]), group["provider"]
    if not page or provider not in {"wechat", "university", "team"}:
        raise ValueError("Expected a public university, team or WeChat page")
    host = urlsplit(page).hostname
    if provider == "wechat" and host != "mp.weixin.qq.com":
        raise ValueError("WeChat requires an official public article link")
    raw, final_url = fetch_bytes(page, {host}, max_bytes=6_000_000)
    if not raw.strip():
        raise ValueError("Empty article")
    try:
        decoded = raw.decode("utf-8-sig")
    except UnicodeDecodeError:
        decoded = raw.decode("gb18030")
    try:
        tree = html.fromstring(decoded, parser=html.HTMLParser(no_network=True))
    except etree.LxmlError as exc:
        raise ValueError("Unreadable source page") from exc
    if provider == "wechat":
        body = tree.xpath("//*[@id='js_content']")
        if not body:
            raise ValueError("Public article unavailable. No attempt to bypass access restrictions.")
        tree = body[0]
    allowed = {host, *strings(group.get("file_hosts"))}
    include = include_terms(group)
    seen = set()
    for a in tree.xpath("descendant-or-self::a[@href or @data-link or @data-href]"):
        name = " ".join(a.text_content().split()) or a.get("title", "")
        for target in (a.get("href"), a.get("data-link"), a.get("data-href")):
            if not target:
                continue
            try:
                url = _public_url(urljoin(final_url, target), allowed)
            except (TypeError, ValueError):
                continue
            filename = unquote(urlsplit(url).path).split("/")[-1]
            label = name + " " + filename
            if url in seen or EXCLUDE.search(label) or not (TYPES.search(filename) or TYPES.search(name)):
                continue
            if not wanted(label, include):
                continue
            row = candidate(group, page, url, name or filename, provider)
            if row:
                seen.add(url)
                yield row
    if not seen:
        raise ValueError("No accessible work attachment. Keep the article as a lead only.")


def discover_public(config, errors):
    for field, adapter in (("repositories", github_files), ("articles", attachments)):
        for group in config.get(field, []):
            try:
                yield from adapter(group)
            except (ValueError, TypeError, KeyError, OSError, UnicodeError) as exc:
                from acquire_materials import clean
                errors.append({"stage": field, "reason": clean(str(exc))[:180]})
