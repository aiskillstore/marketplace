"""Public title searches for candidate PDFs. A hit establishes neither an award nor reuse rights.

One title request per call. Europe PMC also checks up to 'limit' public PMC file listings.
Coordinate separate processes when sharing API quotas.
https://developers.zenodo.org/ and https://help.zenodo.org/guides/search/
https://info.arxiv.org/help/api/user-manual.html and https://info.arxiv.org/help/api/tou.html
https://europepmc.org/RestfulWebService and https://pmc.ncbi.nlm.nih.gov/tools/pmcaws/
"""
from __future__ import annotations

import json
import re
from threading import Lock
import time
import unicodedata
from urllib.parse import quote, unquote, urlencode

from lxml import etree

from material_download import fetch_bytes

_PMC_HOST = "pmc-oa-opendata.s3.amazonaws.com"
DOWNLOAD_HOSTS = {"zenodo": {"zenodo.org"}, "arxiv": {"arxiv.org"}, "europepmc": {_PMC_HOST}}
PROVIDERS = tuple(DOWNLOAD_HOSTS)
_INTERVAL = {"zenodo": 2.1, "arxiv": 3.1, "europepmc": 0.5}
_LOCK = {p: Lock() for p in PROVIDERS}
_NEXT = {}
_ATOM = "{http://www.w3.org/2005/Atom}"
_PRIVATE = re.compile(
    r"\\|://|\bfile:|(?:^|[\s(\"'])\s*(?:[a-z]:|\.{1,2}|~)?/\S|"
    r"\b(?:token|password|secret|signature|api[-_]?key|authorization)\s*[:=]", re.I)


def _title(value):
    if not isinstance(value, str) or not 1 <= len(value) <= 512:
        return ""
    text = " ".join(value.split())
    if _PRIVATE.search(unquote(text)) or re.search(r"[\x00-\x1f\x7f\ud800-\udfff]", text):
        return ""
    return text


def _fold(text):
    return "".join(c for c in unicodedata.normalize("NFKC", text).casefold() if c.isalnum())


def _fetch(provider, host, path, params):
    url = f"https://{host}{path}?" + urlencode(params)
    with _LOCK[provider]:
        delay = _NEXT.get(provider, 0) - time.monotonic()
        if delay > 0:
            time.sleep(delay)
        _NEXT[provider] = time.monotonic() + _INTERVAL[provider]
        data, _ = fetch_bytes(url, {host}, max_bytes=4_000_000)
    return data


def _json(data):
    try:
        return json.loads(data)
    except RecursionError as exc:
        raise ValueError("Metadata exceeds nesting limit") from exc


def _xml(data, tag):
    try:
        root = etree.fromstring(data, etree.XMLParser(resolve_entities=False, no_network=True, load_dtd=False))
    except etree.XMLSyntaxError as exc:
        raise ValueError("Invalid repository XML") from exc
    if root.tag != tag or root.getroottree().docinfo.doctype:
        raise ValueError("Invalid repository feed")
    return root


def _zenodo(phrase, limit):
    data = _fetch("zenodo", "zenodo.org", "/api/records",
                  {"q": f'title:"{phrase}"', "size": min(25, limit * 3), "sort": "bestmatch"})
    payload = _json(data)
    hits = payload.get("hits") if isinstance(payload, dict) else None
    if not isinstance(hits, dict) or not isinstance(hits.get("hits"), list) or payload.get("error"):
        raise ValueError("Invalid Zenodo search result")
    for record in hits["hits"]:
        if not isinstance(record, dict):
            continue
        rid, meta, access = str(record.get("id")), record.get("metadata"), record.get("access", {})
        if (not re.fullmatch(r"[1-9][0-9]{0,18}", rid) or not isinstance(meta, dict)
                or not isinstance(access, dict) or record.get("status", "published") != "published"
                or record.get("is_published", True) is not True):
            continue
        kind = meta.get("resource_type")
        if isinstance(kind, dict) and kind.get("type", kind.get("id")) in (
                "dataset", "software", "image", "video", "presentation", "poster"):
            continue
        # Metadata may be public while the attached files remain restricted.
        rights = meta.get("access_right")
        if (rights not in (None, "open") or access.get("files", "public") != "public"
                or access.get("record", "public") != "public"
                or (rights is None and access.get("files") != "public")):
            continue
        files = record.get("files")
        if isinstance(files, dict) and files.get("enabled", True) is True:
            files = files.get("entries")
            files = list(files.values()) if isinstance(files, dict) else None
        if not isinstance(files, list):
            continue
        page = "https://zenodo.org/records/" + rid
        for item in files:
            key = item.get("key") if isinstance(item, dict) else None
            # Use only the public record ID and a single filename, never arbitrary metadata URLs.
            if (isinstance(key, str) and len(key) <= 255 and not key.startswith(".")
                    and re.fullmatch(r"[^/\\%:?#\x00-\x1f\x7f\ud800-\udfff]+\.pdf", key, re.I)):
                yield meta.get("title"), page, page + "/files/" + quote(key, safe="")


def _arxiv(phrase, limit):
    data = _fetch("arxiv", "export.arxiv.org", "/api/query",
                  {"search_query": f'ti:"{phrase}"', "max_results": limit})
    root = _xml(data, _ATOM + "feed")
    for entry in root.findall(_ATOM + "entry"):
        title, identifier = entry.findtext(_ATOM + "title"), entry.findtext(_ATOM + "id") or ""
        if title == "Error" or "/api/errors" in identifier:
            raise ValueError("arXiv rejected the title search")
        match = re.fullmatch(r"https?://arxiv\.org/abs/((?:[0-9]{4}\.[0-9]{4,5}|"
                             r"[a-zA-Z][a-zA-Z.-]*/[0-9]{7})(?:v[1-9][0-9]*)?)", identifier)
        if not match:
            continue
        # Legacy Atom records contain http links. Emit HTTPS only for the same paper and version.
        rid = match[1]
        for link in entry.findall(_ATOM + "link"):
            if link.get("type") != "application/pdf" and link.get("title") != "pdf":
                continue
            url = link.get("href", "").replace("http://", "https://", 1)
            pdf = "https://arxiv.org/pdf/" + rid
            if url in (pdf, pdf + ".pdf"):
                yield title, "https://arxiv.org/abs/" + rid, url


def _europepmc(phrase, limit):
    # Search EBI metadata. For open records, check the official NLM Open Data file
    # inventory rather than assuming that a version 1 PDF exists for every PMCID.
    data = _fetch("europepmc", "www.ebi.ac.uk", "/europepmc/webservices/rest/search", {
        "query": f'TITLE:"{phrase}" AND OPEN_ACCESS:Y AND HAS_PDF:Y AND IN_EPMC:Y',
        "format": "json", "resultType": "lite", "pageSize": 2 * limit,
    })
    payload = _json(data)
    hits = payload.get("resultList") if isinstance(payload, dict) else None
    if not isinstance(hits, dict) or not isinstance(hits.get("result"), list) or payload.get("error"):
        raise ValueError("Invalid Europe PMC search result")
    seen = set()
    ns = "{http://s3.amazonaws.com/doc/2006-03-01/}"
    for item in hits["result"]:
        if len(seen) >= limit:
            break
        if not isinstance(item, dict) or any(item.get(k) != "Y" for k in ("isOpenAccess", "hasPDF", "inEPMC")):
            continue
        pmcid, title = item.get("pmcid"), _title(item.get("title"))
        if (not isinstance(pmcid, str) or not re.fullmatch(r"PMC[1-9][0-9]{0,11}", pmcid)
                or pmcid in seen or _fold(phrase) not in _fold(title)):
            continue
        seen.add(pmcid)
        listing = _fetch("europepmc", _PMC_HOST, "/", {"list-type": 2, "prefix": pmcid + ".", "max-keys": 50})
        root = _xml(listing, ns + "ListBucketResult")
        for key in root.iterfind(f"{ns}Contents/{ns}Key"):
            # Exclude supplements, other articles and mismatched versions.
            if re.fullmatch(rf"({pmcid}\.[1-9][0-9]*)/\1\.pdf", key.text or ""):
                yield title, f"https://pmc.ncbi.nlm.nih.gov/articles/{pmcid}/", f"https://{_PMC_HOST}/{key.text}"
                break


def search(provider: str, query: str, limit: int = 5) -> list[dict]:
    """Look up a public title or title phrase. Never fetch the linked PDF here."""
    phrase = _title(query)
    needle = _fold(phrase)
    if provider not in PROVIDERS or not needle or type(limit) is not int or not 1 <= limit <= 25:
        raise ValueError("Expected zenodo, arxiv or europepmc, a public title and a limit from 1 to 25")
    adapter = {"zenodo": _zenodo, "arxiv": _arxiv, "europepmc": _europepmc}[provider]
    rows, seen = [], set()
    for raw, page, url in adapter(phrase.replace('"', ' '), limit):
        title = _title(raw)
        if url in seen or needle not in _fold(title):
            continue
        rows.append({"title": title, "page": page, "url": url, "provider": provider})
        seen.add(url)
        if len(rows) == limit:
            break
    return rows
