#!/usr/bin/env python3
"""PickOSS | Discover open source software. Read-only public queries, JSON output."""

import argparse
import http.client
import json
import math
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from urllib import error, parse, request

API = "https://api.github.com"
SLUG = re.compile(r"[a-zA-Z0-9][-a-zA-Z0-9_.]*/[a-zA-Z0-9_.-]+")
MAX_PAGE = 2_000_000


class FetchError(Exception):
    def __init__(self, message, code=None):
        super().__init__(message)
        self.code = code


def fetch(url, *, raw=False, wait=0, attempts=3):
    """Bound requests and rate-limit sleep. Never read or send user credentials."""
    req = request.Request(
        url, headers={"User-Agent": "PickOSS/4.0", "Accept": "*/*" if raw else "application/json"}
    )
    for i in range(attempts):
        try:
            with request.urlopen(req, timeout=18) as r:
                b = r.read(MAX_PAGE + 1)
            if len(b) > MAX_PAGE and not raw:
                raise FetchError("response too large")
            return b[:MAX_PAGE].decode("utf-8", "replace") if raw else json.loads(b)
        except error.HTTPError as e:
            if e.code in (403, 429):
                h = e.headers
                limited = (
                    e.code == 429 or h.get("X-RateLimit-Remaining") == "0" or h.get("Retry-After")
                )
                delay = 0
                if limited:
                    try:
                        delay = max(
                            1,
                            int(h["Retry-After"])
                            if h.get("Retry-After")
                            else int(h["X-RateLimit-Reset"]) - int(time.time()) + 2,
                        )
                    except (ValueError, TypeError, KeyError):
                        delay = 0
                if 0 < delay <= wait and i + 1 < attempts:
                    print(f"GitHub rate limit, waiting {delay}s", file=sys.stderr)
                    time.sleep(delay)
                    wait -= delay
                    continue
                reason = "rate limited" if limited else "access denied"
                raise FetchError(
                    f"HTTP {e.code} {reason}, retry delay seconds: {delay or 'unknown'}", e.code
                )
            if e.code < 500 or i + 1 == attempts:
                raise FetchError(f"HTTP {e.code}", e.code)
        except (OSError, ValueError, http.client.HTTPException) as exc:
            if i + 1 == attempts:
                raise FetchError(type(exc).__name__)
        time.sleep(1 + i)


def valid(n):
    return bool(isinstance(n, str) and SLUG.fullmatch(n) and n.split("/")[1] not in (".", ".."))


def readme(n):
    if not valid(n):
        return "", "invalid repository"
    for name in ("README.md", "readme.md", "README.rst", "README"):
        try:
            b = fetch(f"https://raw.githubusercontent.com/{n}/HEAD/{name}", raw=True, attempts=2)
            return b, name
        except FetchError as e:
            if e.code != 404:
                return "", str(e)
    return "", "README not located"


def meta(r):
    return dict(
        repo=r["full_name"],
        url="https://github.com/" + r["full_name"],
        stars=r["stargazers_count"],
        license=(r.get("license") or {}).get("spdx_id"),
        pushed_at=r.get("pushed_at"),
        archived=r.get("archived"),
        fork=r.get("fork"),
        disabled=r.get("disabled"),
        branch=r.get("default_branch"),
        description=(r.get("description") or "")[:800],
        topics=r.get("topics") or [],
    )


def compact(s):
    return " ".join(s.casefold().split())


def pattern(group):
    words = [compact(x) for x in group.split("|") if compact(x)]
    if not words:
        raise ValueError("empty term group")
    return re.compile(
        "|".join(
            (r"(?<![a-z0-9])" if x[0].isascii() and x[0].isalnum() else "")
            + re.escape(x)
            + (r"(?![a-z0-9])" if x[-1].isascii() and x[-1].isalnum() else "")
            for x in words
        )
    )


def hints(text, groups):
    text = compact(text)
    hits = {}
    for g in groups:
        m = pattern(g).search(text)
        if m:
            hits[g] = text[max(0, m.start() - 65) : m.end() + 85]
    return hits


def collect(routes, minimum):
    # Track per-query positions without letting a single very broad route dominate.
    pool = {}
    for route in routes:
        for rank, item in enumerate(route["items"], 1):
            n = item.get("full_name")
            if (
                not valid(n)
                or item.get("archived")
                or item.get("disabled")
                or item.get("stargazers_count", 0) < minimum
            ):
                continue
            r = pool.setdefault(n.lower(), meta(item))
            r.setdefault("positions", {})[route["query"]] = rank
    return list(pool.values())


# Ranking is for deciding what to verify, not for asserting compatibility.
KIND_RE = {
    "cli": r"\b(?:cli|command[- ]line|terminal (?:tool|utility|app)|console application|shell utility|commandline)\b|命令行",
    "server": r"\b(?:self[- ]?host(?:ed|ing|able)?|docker(?:ized)?|on[- ]premises?|helm chart|deploy your own|server application)\b|自托管|私有部署",
    "library": r"\b(?:library|sdk|bindings?|module|crate|framework|package|api client)\b|开发库",
    "app": r"\b(?:app|application|desktop|gui|graphical|menu bar|web ui|webui|dmg|appimage|installer)\b|桌面|客户端|图形界面",
    "skill": r"\b(?:skills?|skill.md)\b",
    "mcp": r"\b(?:mcp server|model context protocol|mcp tool|mcp service|mcp integration)\b",
}
COLLECTION = re.compile(
    r"^(?:awesome|best of) |\b(?:curated (?:list|collection|directory)|awesome list|list of (?:resources|tools|projects|links)|learning resources|link collection|cheat sheet|interview questions|list of awesome)\b|资源合集|项目清单"
)
NOISE = re.compile(
    r"\b(?:contributors?|sponsors?|thanks to|inspired by|related projects?|other projects?|alternatives? to try|roadmap|future plans?|planned features?|coming soon|not (?:yet )?(?:supported|available|implemented)|not currently supported|does not support|doesn't support|unsupported|work in progress)\b|不支持|尚未支持|未来计划|计划支持|^\s*[-*] \[ \]",
    re.I,
)
NEG = re.compile(
    r"\b(?:not (?:yet )?(?:supported|available|implemented)|does not support|doesn't support|unsupported|not currently supported)\b|不支持|尚未支持",
    re.I,
)
GENERIC = {
    "a",
    "an",
    "the",
    "for",
    "and",
    "on",
    "app",
    "apps",
    "application",
    "tool",
    "tools",
    "free",
    "software",
    "open",
    "source",
    "alternative",
    "server",
    "cli",
    "mcp",
    "mac",
    "macos",
    "os",
    "windows",
    "linux",
    "desktop",
    "web",
    "self",
    "hosted",
    "android",
    "ios",
    "library",
    "service",
    "gui",
    "offline",
    "local",
    "online",
    "manager",
    "cross",
    "platform",
}


def normalize(s):
    # Normalize hyphenated topic names without destroying flags like --batch.
    return compact(re.sub(r"(?<=\w)[_-](?=\w)", " ", s))


def sections(body):
    """Remove badges, URLs and nearby unrelated roadmap/credit sections."""
    text = re.sub(r"<!--.*?-->", " ", body[:180000], flags=re.S)
    text = re.sub(
        r"!\[[^\]\n]{0,220}\]\([^\n)]{1,500}\)|https?://[^\s)]+|<[^>\n]{1,300}>", " ", text
    )
    good = []
    warn = []
    level = 0
    for line in text.splitlines():
        line = line.strip()
        if not line:
            continue
        head = re.match(r"^(#{1,6})\s", line)
        if head and len(head[1]) <= level:
            level = 0
        if head and NOISE.search(line):
            level = len(head[1])
        if level or NOISE.search(line):
            if NEG.search(line):
                warn.append(line)
            continue
        if line.count("](") > 4 or line.count("|") > 12:
            continue
        line = re.sub(r"\[([^\]\n]{1,150})\]\([^\n)]{0,400}\)", r"\1", line)
        line = re.sub(r"[*\x60#]+", " ", line)
        if line.strip():
            good.append(line)
    return normalize("\n".join(good)), normalize("\n".join(warn))


def _anchors(routes):
    words = []
    for item in routes:
        q = re.sub(r"\S+:\S+", " ", item["query"])
        w = [v for v in re.findall(r"[\w]+", normalize(q)) if v not in GENERIC and len(v) > 1]
        if w and w not in words:
            words.append(w)
    return words


def _topic(text, anchors):
    tokens = set(re.findall(r"\w+", text))
    return max(
        (
            sum(
                w in tokens
                or w + "s" in tokens
                or (w.endswith("s") and w[:-1] in tokens)
                or (re.search(r"[一-鿿ぁ-ヿ가-힣]", w) is not None and w in text)
                for w in phrase
            )
            / len(phrase)
            for phrase in anchors
        ),
        default=0,
    )


def _together(text, patterns, span=220):
    """Max distinct requirements in a short passage, capping repetitive document matches."""
    if len(patterns) < 2 or not text:
        return 0
    from collections import Counter
    from itertools import islice

    hits = sorted(
        (m.start(), j) for j, pat in enumerate(patterns) for m in islice(pat.finditer(text), 80)
    )
    left = best = 0
    qty = Counter()
    for pos, j in hits:
        qty[j] += 1
        while pos - hits[left][0] > span:
            old = hits[left][1]
            qty[old] -= 1
            if not qty[old]:
                del qty[old]
            left += 1
        best = max(best, len(qty))
    return best


def rank_pool(
    routes,
    *,
    minimum=0,
    groups=(),
    kind="app",
    depth=12,
    loader=readme,
    focus="",
    reserve=8,
    broaden=False,
):
    """Evaluate product identity, then evidence. Never infer that a missing mention is a failure."""
    pool = collect(routes, minimum)
    groups = list(dict.fromkeys(groups))
    norms = [normalize(g) for g in groups]
    compiled = [pattern(g) for g in norms]
    focus_re = pattern(normalize(focus)) if focus.strip() else None
    anchors = _anchors(routes)

    def assess(r, body=""):
        name = normalize(r["repo"].split("/")[1])
        lead = normalize(name + " " + r["description"])
        summary = lead + " " + normalize(" ".join(r["topics"]))
        txt, risks = sections(body) if body else ("", "")
        intro = txt[:1350]
        role = KIND_RE.get(kind)
        signs = []
        notes = {}
        header_hits = 0
        matched = 0
        conflict = []
        for group, pat in zip(groups, compiled):
            in_meta = pat.search(summary)
            m = in_meta or pat.search(txt)
            if m:
                text = summary if in_meta else txt
                notes[group] = text[max(0, m.start() - 58) : m.end() + 85]
                matched += 1
                if in_meta:
                    header_hits += 1
            if risks and pat.search(risks):
                conflict.append(group)
        r["term_hints"] = notes
        r["not_seen"] = [g for g in groups if g not in notes]
        r["conflicting_mentions"] = conflict
        direct = [p for q, p in r["positions"].items() if "in:readme" not in q.casefold()]
        identity = "unspecified"
        topical = _topic(summary, anchors)
        relevance = 16 * topical + 5 * _topic(intro, anchors)
        if focus_re:
            if focus_re.search(lead):
                identity = "description"
                relevance += 18
            elif focus_re.search(summary):
                identity = "topics"
                relevance += 12
            elif focus_re.search(intro):
                identity = "intro"
                relevance += 9
            elif focus_re.search(txt):
                identity = "body"
                relevance -= 4
            else:
                identity = "unseen"
                relevance -= 13
        if identity in ("body", "unseen"):
            signs.append("weak product match")
        if direct:
            relevance += 4
        if not direct:
            signs.append("README search only")
            relevance -= 6 if topical < 0.6 else 1
        form = "unspecified"
        if role:
            if re.search(role, summary):
                form = "description"
                relevance += 13
            elif re.search(role, intro):
                form = "intro"
                relevance += 9
            elif re.search(role, txt):
                form = "body"
                relevance += 3
            else:
                form = "unseen"
                relevance -= 4 if kind == "app" else 12
                signs.append("delivery form unconfirmed")
        if kind not in ("any", "skill") and (
            COLLECTION.search(lead) or re.search(r"^(?:awesome|best of|curated) ", name)
        ):
            relevance -= 62
            signs.append("possible directory")
        if (
            kind in ("cli", "server", "app")
            and re.search(
                r"\b(?:sdk|library|bindings|boilerplate|template|plugin|wrapper|framework|starter kit|example project)\b",
                lead,
            )
            and form not in ("description", "intro")
        ):
            relevance -= 22
            signs.append("possible component")
        if (
            kind == "cli"
            and form not in ("description", "intro")
            and re.search(r"\b(browser|web app|web interface|gui|react|javascript module)\b", lead)
        ):
            relevance -= 16
            signs.append("check CLI entry point")
        if kind == "mcp" and not re.search(
            r"\bmcp\b|model context protocol", summary + " " + intro
        ):
            relevance -= 23
            signs.append("check MCP implementation")
        if kind == "skill" and not re.search(r"\bskills?\b", summary + " " + intro):
            relevance -= 20
            signs.append("check SKILL.md")
        if conflict:
            signs.append("check negative statements")
        if r["license"] in (None, "NONE", "NOASSERTION"):
            signs.append("verify license file")
        else:
            relevance += 4
        if r["fork"]:
            relevance -= 6
        # Coverage is counted once per requirement, not once per synonym.
        near = max(_together(summary, compiled), _together(txt, compiled))
        r["nearby_groups"] = near
        if groups:
            relevance += (42 * matched + 18 * header_hits + 16 * max(0, near - 1)) / len(groups)
            if matched == len(groups):
                relevance += 6
        ranks = list(r["positions"].values())
        relevance += min(6, (len(ranks) - 1) * 2) + 10 / math.sqrt(min(direct or ranks))
        # Reward corroboration across independent searches, with a bounded popularity
        # bonus for on-topic products only. A lone README mention is weak evidence.
        if (
            broaden
            and direct
            and (identity in ("intro", "topics", "description") or topical >= 0.65)
        ):
            relevance += 4 * min(2, len(direct) - 1)
            relevance += min(15, 3 * math.log10(1 + r["stars"]))
        else:
            relevance += min(4, math.log10(r["stars"] + 1))
        r.update(
            focus_evidence=identity,
            kind_evidence=form,
            review_flags=signs,
            score=round(relevance, 2),
        )

    def sort():
        pool.sort(key=lambda r: (-r["score"], r["repo"].casefold()))

    def scan(rows):
        if not rows:
            return
        with ThreadPoolExecutor(max_workers=4) as workers:
            for r, (txt, status) in zip(rows, workers.map(loader, [x["repo"] for x in rows])):
                r["readme_status"] = status
                r["readme_available"] = bool(txt)
                if txt:
                    assess(r, txt)

    for r in pool:
        assess(r)
    sort()
    if depth:
        scan(pool[:depth])
        sort()
        strong = sum(
            not r["not_seen"]
            and not r["conflicting_mentions"]
            and r.get("readme_available")
            and r["focus_evidence"] not in ("unseen", "body")
            and r["kind_evidence"] != "unseen"
            for r in pool[:3]
        )
        if reserve > 0 and strong < 3:
            scan([r for r in pool if "readme_status" not in r][:reserve])
            sort()
    return pool


def routes_for(queries, minimum, expand):
    for s in dict.fromkeys(queries):
        suffix = f" stars:>={minimum} archived:false"
        if re.search(r"(^|\s)(stars|archived):", s, re.I):
            raise ValueError("set the star threshold with --min-stars, archived repos are excluded")
        for where in (
            [""]
            if not expand or re.search(r"(^|\s)in:", s)
            else [" in:name,description", " in:readme"]
        ):
            yield s.strip() + suffix + where


def search(a):
    routes = []
    errors = []
    incomplete = []
    wait = a.wait
    broaden = getattr(a, "broaden", False)
    page_size = max(30, a.page_size) if broaden else a.page_size
    for q in routes_for(a.query, a.min_stars, a.expand):
        url = API + "/search/repositories?" + parse.urlencode(dict(q=q, per_page=page_size))
        start = time.monotonic()
        try:
            d = fetch(url, wait=wait)
            if not isinstance(d, dict) or not isinstance(d.get("items"), list):
                raise FetchError("unexpected response")
            routes.append(dict(query=q, items=d["items"]))
            if d.get("incomplete_results"):
                incomplete.append(q)
        except FetchError as e:
            errors.append(dict(query=q, error=str(e)))
            if e.code in (403, 429):
                break
        finally:
            wait = max(0, wait - int(time.monotonic() - start))
    cache = {}

    def load(n):
        if n not in cache:
            cache[n] = readme(n)
        return cache[n]

    pool = rank_pool(
        routes,
        loader=load,
        minimum=a.min_stars,
        groups=a.term,
        kind=a.kind,
        depth=a.depth,
        focus=getattr(a, "focus", ""),
        reserve=getattr(a, "reserve", 8),
        broaden=broaden,
    )
    result = dict(
        status=("failed" if not routes else "partial") if errors or incomplete else "ok",
        errors=errors,
        incomplete=incomplete,
        queries=[dict(q=r["query"], returned=len(r["items"])) for r in routes],
        total=len(pool),
        readmes_attempted=sum("readme_status" in r for r in pool),
        readmes_unavailable=sum(r.get("readme_available") is False for r in pool),
        results=pool[: a.limit],
    )
    if getattr(a, "must", None):
        from review import packet

        result["as_of"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
        return packet(
            result,
            a.must,
            a.term,
            a.min_stars,
            load,
            preferences=getattr(a, "prefer", ()),
            preference_terms=getattr(a, "prefer_term", ()),
        )
    return result


def inspect_one(n, groups):
    if not valid(n):
        return dict(repo=n, error="invalid repository")
    try:
        r = meta(fetch(f"{API}/repos/{n}"))
    except FetchError as e:
        if e.code == 404:
            return dict(repo=n, error=str(e))
        # The public README remains independently verifiable if metadata is unavailable.
        body, status = readme(n)
        if not body:
            return dict(repo=n, error=str(e), readme_status=status)
        return dict(
            repo=n,
            metadata_error=str(e),
            readme_status=status,
            readme_available=True,
            readme_url="https://github.com/" + n + "#readme",
            readme_hints=hints(body, groups),
            releases_url="https://github.com/" + n + "/releases",
            release_note="unverified; check https://github.com/" + n + "/releases",
        )
    body, status = readme(r["repo"])
    r.update(
        readme_status=status,
        readme_available=bool(body),
        readme_url=r["url"] + "#readme",
        readme_hints=hints(body, groups),
    )
    try:
        rel = fetch(f"{API}/repos/{n}/releases/latest")
        names = [x["name"] for x in rel.get("assets", [])]
        r.update(
            release=dict(
                tag=rel.get("tag_name"),
                published=rel.get("published_at"),
                url=rel.get("html_url"),
                assets=names[:80],
                asset_count=len(names),
            )
        )
    except FetchError as e:
        r["releases_url"] = r["url"] + "/releases"
        r["release_note"] = "no published non-prerelease found" if e.code == 404 else str(e)
    return r


def catalog(a):
    if a.source == "skill":
        url = "https://skills.sh/api/search?" + parse.urlencode(dict(q=a.keyword, limit=a.limit))
        d = fetch(url)
        if not isinstance(d, dict) or not isinstance(d.get("skills"), list):
            raise FetchError("skills catalog format changed")
        return [
            dict(
                name=x.get("name"),
                source=x.get("source"),
                installs=x.get("installs"),
                url="https://skills.sh/" + parse.quote(str(x.get("id", "")), safe="/"),
            )
            for x in d["skills"][: a.limit]
        ]
    url = "https://registry.modelcontextprotocol.io/v0.1/servers?" + parse.urlencode(
        dict(search=a.keyword, limit=a.limit, version="latest")
    )
    d = fetch(url)
    if not isinstance(d, dict) or not isinstance(d.get("servers"), list):
        raise FetchError("MCP registry format changed")
    rows = []
    for entry in d["servers"][: a.limit]:
        x = entry.get("server", {})
        rows.append(
            dict(
                name=x.get("name"),
                version=x.get("version"),
                description=x.get("description"),
                repository=(x.get("repository") or {}).get("url"),
                packages=[p.get("identifier") for p in (x.get("packages") or [])],
                transports=[p.get("type") for p in x.get("remotes") or []],
            )
        )
    return rows


def main():
    p = argparse.ArgumentParser(description=__doc__)
    sub = p.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("search", help="Rank GitHub repositories or collect evidence with --must")
    s.add_argument(
        "-q", "--query", action="append", required=True, help="short public query, repeat up to 4"
    )
    s.add_argument(
        "--must",
        action="append",
        default=[],
        help="local requirement label per --term; enables review packet",
    )
    s.add_argument(
        "--prefer",
        action="append",
        default=[],
        help="Local preference, highest priority first. Requires --must and compares all returned candidates.",
    )
    s.add_argument(
        "--prefer-term",
        action="append",
        default=[],
        help="Local README synonyms for each --prefer, in matching order. Does not change retrieval.",
    )
    s.add_argument("--min-stars", type=int, default=0)
    s.add_argument(
        "--kind", choices=("app", "any", "skill", "mcp", "server", "cli", "library"), default="app"
    )
    s.add_argument("--focus", default="", help="product category or purpose, synonyms split with |")
    s.add_argument(
        "--reserve", type=int, default=8, help="extra README scans if top 3 lack evidence, 0 to 12"
    )
    s.add_argument(
        "--expand", action="store_true", help="search name/description and README separately"
    )
    s.add_argument("--depth", type=int, default=12, help="READMEs to scan, 0 to 24")
    s.add_argument(
        "--broaden",
        action="store_true",
        help="Use at least 30 results per route and favor relevant projects found by multiple queries. Use as a follow-up search.",
    )
    s.add_argument("--page-size", type=int, default=15)
    s.add_argument("--wait", type=int, default=65, help="maximum rate-limit wait budget in seconds")
    c = sub.add_parser("catalog", help="Search the skills.sh or MCP registry")
    c.add_argument("source", choices=("skill", "mcp"))
    c.add_argument("keyword")
    v = sub.add_parser("inspect", help="Check repository metadata, README and release assets")
    v.add_argument("repos", nargs="+")
    for cmd in (s, v):
        cmd.add_argument(
            "--term",
            action="append",
            default=[],
            help="one feature per group, synonyms separated by |",
        )
    for cmd in (s, c):
        cmd.add_argument("--limit", type=int, default=6)
    a = p.parse_args()
    if a.cmd in ("search", "catalog") and not 1 <= a.limit <= 30:
        p.error("limit 1..30")
    if a.cmd == "search" and (
        len(a.query) > 4
        or any(not q.strip() for q in a.query)
        or a.min_stars < 0
        or not 0 <= a.reserve <= 12
        or not 0 <= a.depth <= 24
        or not 1 <= a.page_size <= 50
        or not 0 <= a.wait <= 180
    ):
        p.error(
            "1..4 queries, stars >= 0, reserve 0..12, depth 0..24, page size 1..50, wait 0..180"
        )
    if (
        a.cmd == "search"
        and a.must
        and (
            len(a.must) != len(a.term)
            or any(not m.strip() for m in a.must)
            or len(set(a.must)) != len(a.must)
        )
    ):
        p.error("provide one distinct nonempty --must per --term")
    if a.cmd == "search" and a.prefer_term and len(a.prefer_term) != len(a.prefer):
        p.error("supply one --prefer-term per --prefer, or omit all --prefer-term options")
    if a.cmd == "search" and a.prefer:
        labels = [compact(x) for x in a.prefer + a.must]
        if not a.must or not all(labels) or len(set(labels)) != len(labels):
            p.error("--prefer needs --must and distinct nonempty preferences and requirements")
    if a.cmd == "inspect" and len(a.repos) > 8:
        p.error("inspect at most 8 repositories")
    try:
        for group in getattr(a, "term", []) + getattr(a, "prefer_term", []):
            pattern(group)
        if a.cmd == "search":
            out = search(a)
        elif a.cmd == "catalog":
            out = dict(status="ok", source=a.source, results=catalog(a))
        else:
            rows = [inspect_one(n, a.term) for n in dict.fromkeys(a.repos)]
            status = (
                "failed"
                if all("error" in r for r in rows)
                else (
                    "partial"
                    if any(
                        "error" in r
                        or "metadata_error" in r
                        or not r.get("readme_available")
                        or (
                            "release_note" in r and not r["release_note"].startswith("no published")
                        )
                        for r in rows
                    )
                    else "ok"
                )
            )
            out = dict(status=status, results=rows)
    except (ValueError, FetchError, KeyError, TypeError) as e:
        out = dict(status="failed", error=str(e))
    if "as_of" not in out:
        out["as_of"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    print(json.dumps(out, ensure_ascii=False, indent=2))
    return 2 if out["status"] == "failed" else 0


if __name__ == "__main__":
    raise SystemExit(main())
