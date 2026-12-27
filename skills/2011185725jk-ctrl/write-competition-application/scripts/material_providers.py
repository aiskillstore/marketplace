"""Keyless public metadata adapters. No local documents, credentials or full-text downloads."""
from __future__ import annotations

import html
import json
import re
from functools import wraps
from http.client import HTTPException
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen

AGENT = "CompetitionMaterialSearch/1.0 (https://github.com/2011185725jk-ctrl/write-competition-application)"
MAX_BYTES = 4 * 1024 * 1024


def _provider(search):
    """Normalize malformed service replies into errors a multi-source search can report."""
    @wraps(search)
    def checked(query: str, limit: int) -> list[dict]:
        if type(limit) is not int or not 1 <= limit <= 100:
            raise ValueError("Use an integer result limit from 1 to 100")
        if not isinstance(query, str) or not query.strip():
            raise ValueError("Provide a public query")
        try:
            return search(query.strip(), limit)[:limit]
        except (AttributeError, TypeError, KeyError, IndexError) as exc:
            raise ValueError(f"Unexpected {search.__name__} metadata response") from exc
    return checked


def _fetch(url: str, params: dict) -> dict:
    request = Request(url + "?" + urlencode(params, doseq=True),
                      headers={"User-Agent": AGENT, "Accept": "application/json"})
    try:
        with urlopen(request, timeout=15) as response:
            data = response.read(MAX_BYTES + 1)
    except HTTPException as exc:
        raise OSError("Incomplete metadata response") from exc
    if len(data) > MAX_BYTES:
        raise ValueError("Metadata response too large, reduce the result limit")
    payload = json.loads(data)
    if not isinstance(payload, dict) or payload.get("errors") or payload.get("error"):
        raise ValueError("Search provider returned an error or invalid JSON structure")
    return payload


def _items(payload: dict, *keys: str) -> list[dict]:
    for key in keys:
        if not isinstance(payload, dict) or key not in payload:
            raise ValueError(f"Provider response missing {key}")
        payload = payload[key]
    if not isinstance(payload, list) or not all(isinstance(row, dict) for row in payload):
        raise ValueError("Invalid provider result list")
    return payload


def _text(value, length=500) -> str:
    if isinstance(value, list):
        value = ", ".join(str(v) for v in value if v)
    text = html.unescape(re.sub(r"<[^>]*>", " ", str(value or "")))
    return " ".join(text.split())[:length]


def _doi(value) -> str:
    doi = str(value or "").strip()
    if not re.fullmatch(r"10\.\d{4,9}/\S+", doi):
        raise ValueError("Missing or invalid DOI")
    return "https://doi.org/" + quote(doi, safe="/")


def _row(kind, title, page, author, year, license_hint, description):
    return {"kind": kind, "title": _text(title), "page": page,
            "author": _text(author), "year": _text(year, 4),
            "license": _text(license_hint), "description": _text(description),
            "review": "pending"}


@_provider
def crossref(query: str, limit: int) -> list[dict]:
    payload = _fetch("https://api.crossref.org/works", {
        "query.bibliographic": query, "filter": "type:journal-article", "rows": limit,
        "select": "DOI,title,author,published,container-title",
    })
    results = []
    for item in _items(payload, "message", "items"):
        authors = [a.get("name") or " ".join(filter(None, (a.get("given"), a.get("family"))))
                   for a in item.get("author") or []]
        dates = (item.get("published") or {}).get("date-parts") or []
        year = dates[0][0] if dates and dates[0] else ""
        # A bibliographic record or text-mining license does not license an article's figures.
        results.append(_row("paper", item.get("title"), _doi(item.get("DOI")), authors, year,
                            "", item.get("container-title")))
    return results


@_provider
def datacite(query: str, limit: int) -> list[dict]:
    payload = _fetch("https://api.datacite.org/dois", {
        "query": query, "resource-type-id": "dataset", "page[size]": min(100, limit * 3), "sort": "relevance",
        "fields[dois]": "doi,titles,creators,types,publicationYear,rightsList,descriptions",
    })
    results = []
    for entry in _items(payload, "data"):
        item = entry.get("attributes") or {}
        if (item.get("types") or {}).get("resourceTypeGeneral") != "Dataset":
            continue
        titles = [s.get("title") for s in item.get("titles") or []]
        creators = [s.get("name") for s in item.get("creators") or []]
        rights = [s.get("rightsUri") or s.get("rights") for s in item.get("rightsList") or []]
        notes = [s.get("description") for s in item.get("descriptions") or []]
        results.append(_row("dataset", titles, _doi(item.get("doi") or entry.get("id")), creators,
                            item.get("publicationYear"), rights, notes))
    # DataCite can return both version and concept DOIs with identical titles.
    # Prefer a diverse first page, retaining the DOI and license for each separate version.
    words = set(query.casefold().split())
    results.sort(key=lambda r: sum(word in r["title"].casefold() for word in words), reverse=True)
    seen, primary, versions = set(), [], []
    for row in results:
        title = row["title"].casefold()
        if title and title in seen:
            versions.append(row)
        else:
            seen.add(title)
            primary.append(row)
    return primary + versions


# Keep projects whose public metadata suggests a competition context. Verify event and placement manually.
_CONTEST = re.compile(
    r"competition|contest|hackathon|challenge|kaggle|drivendata|zindi|olympiad|devpost|"
    r"比赛|大赛|竞赛|挑战赛|黑客松|コンペ|ハッカソン|해커톤|경진대회|concours|concurso|desafío|wettbewerb",
    re.IGNORECASE,
)


@_provider
def github(query: str, limit: int) -> list[dict]:
    payload = _fetch("https://api.github.com/search/repositories", {
        "q": f"{query} in:name,description,topics is:public fork:false",
        "per_page": min(100, max(30, 4 * limit)),
    })
    results = []
    for item in _items(payload, "items"):
        name = item.get("full_name") or ""
        if item.get("private") or item.get("fork") or not re.fullmatch(r"[\w.-]+/[\w.-]+", name):
            continue
        if not _CONTEST.search(_text([name, item.get("description"), item.get("topics")], 3000)):
            continue
        spdx = (item.get("license") or {}).get("spdx_id")
        if spdx in {"NOASSERTION", "NONE"}:
            spdx = ""
        results.append(_row("code", name, "https://github.com/" + name, (item.get("owner") or {}).get("login"),
                            item.get("created_at"), spdx, item.get("description")))
        if len(results) == limit:
            break
    return results


@_provider
def archive(query: str, limit: int) -> list[dict]:
    phrase = query.replace("\\", " ").replace('"', " ").strip()
    payload = _fetch("https://archive.org/advancedsearch.php", {
        "q": f'"{phrase}" AND mediatype:texts',
        "fl[]": ["identifier", "title", "creator", "year", "licenseurl", "description", "mediatype"],
        "rows": limit, "output": "json",
    })
    results = []
    for item in _items(payload, "response", "docs"):
        identifier = item.get("identifier")
        if not identifier or item.get("mediatype") != "texts":
            continue
        url = "https://archive.org/details/" + quote(identifier, safe="")
        results.append(_row("archive", item.get("title"), url, item.get("creator"), item.get("year"),
                            item.get("licenseurl"), item.get("description")))
    return results


PROVIDERS = {"crossref": crossref, "datacite": datacite, "github": github, "archive": archive}
