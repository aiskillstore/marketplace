#!/usr/bin/env python3
"""Read public SkillRank snapshots and search them locally. Python 3.9+."""

import argparse
import http.client
import json
import re
import sys
import unicodedata
from contextlib import closing
from datetime import datetime, timedelta
from pathlib import Path
from urllib.parse import urlsplit


HOST = "getskillrank.com"
# Historical fixtures can still contain the original Pages deployment URL.
SITE_ALIASES = ("skillrank-bh0.pages.dev", "www.getskillrank.com")
SKILLS = "/api/v1/skills.json"
GUIDES = "/api/v1/guides.json"
GUIDE_PATH = "/api/v1/guides/"
RANKING = "/data/ranking.json"
GROWTH = "/data/growth.json"
HISTORY = "/api/v1/history/"
GAP_LIMIT = timedelta(hours=8)
MAX_BYTES = 5 * 1024 * 1024
WINDOWS = ("7d", "30d", "90d")
REQUIREMENTS = ("none", "optional", "required", "unknown")
TOPICS = ("code", "content", "data", "design", "education", "finance", "marketing",
          "ml", "reading", "science", "security", "tools", "web", "writing")
ALIASES = (
    ("ppt", "pptx", "powerpoint", "presentation", "presentations", "slide",
     "slides", "slideshow", "deck", "幻灯片", "演示文稿", "演示稿"),
    ("arxiv", "预印本"),
    ("obsidian", "黑曜石"),
    ("design", "设计"),
    ("dashboard", "dashboards", "仪表盘"),
    ("web", "网页"),
    ("reading", "论文阅读", "读论文"),
    ("writing", "论文写作", "学术写作"),
    ("code", "coding", "programming", "编程"),
    ("data", "数据"),
    ("marketing", "营销"),
    ("science", "科研"),
    ("security", "安全"),
    ("education", "教育"),
    ("finance", "金融"),
)
CANONICAL = {alias: group[0] for group in ALIASES for alias in group}
# Keep ASCII identifiers whole, even when adjacent to Chinese text.
CJK = "|".join(sorted((k for k in CANONICAL if not k.isascii()), key=len, reverse=True))
WORDS = re.compile(r"[a-z0-9]+|" + CJK + r"|[^\W_]", re.UNICODE)


class DataError(ValueError):
    """A public snapshot was unavailable or could not be trusted."""


def require(condition, message="Invalid SkillRank snapshot"):
    if not condition:
        raise DataError(message)


def valid_repo(value):
    return (isinstance(value, str)
            and re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9-]{0,38}/[A-Za-z0-9_.-]{1,100}", value)
            and value.split("/")[1] not in (".", ".."))


def read_json(path, fixture):
    if path.startswith(GUIDE_PATH):
        require(re.fullmatch(r"[a-z0-9-]{1,80}\.json", path[len(GUIDE_PATH):]), "Unknown guide")
    elif path not in (SKILLS, RANKING, GROWTH, GUIDES):
        require(path.startswith(HISTORY) and path.endswith(".json") and path == path.lower()
                and valid_repo(path[len(HISTORY):-5]), "Unknown endpoint")
    if fixture is not None:
        require(not str(fixture).startswith(("//", "\\\\")), "Use a local fixture")
        if fixture.is_dir():
            filename = fixture / path.lstrip("/")
            require(filename.is_file(), "Missing local snapshot: " + path.lstrip("/"))
        else:
            filename = fixture
            require(filename.suffix.lower() == ".json" and filename.is_file(),
                    "Expected a local JSON snapshot or a site directory")
        with filename.open("rb") as stream:
            raw = stream.read(MAX_BYTES + 1)
    else:
        with closing(http.client.HTTPSConnection(HOST, timeout=12)) as connection:
            connection.request("GET", path, headers={
                "Accept": "application/json", "User-Agent": "SkillRank-Skill/1"})
            with connection.getresponse() as response:
                require(response.status == 200, f"SkillRank returned HTTP {response.status}")
                require(response.headers.get_content_type() == "application/json",
                        "Expected JSON from SkillRank")
                raw = response.read(MAX_BYTES + 1)
    require(len(raw) <= MAX_BYTES, "Snapshot exceeds 5 MiB")
    data = json.loads(raw.decode("utf-8"))
    require(isinstance(data, dict))
    return data


def timestamp(value):
    require(isinstance(value, str) and re.fullmatch(
        r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]{1,6})?Z", value),
        "Expected UTC timestamp")
    try:
        return datetime.fromisoformat(value[:-1] + "+00:00")
    except ValueError:
        raise DataError("Invalid UTC timestamp") from None


def safe_link(value):
    if not isinstance(value, str) or re.search(r"[\s\\\x00-\x1f]", value):
        return None
    try:
        url = urlsplit(value)
    except ValueError:
        return None
    if url.scheme != "https":
        return None
    if url.netloc in SITE_ALIASES:
        return url._replace(netloc=HOST).geturl()
    if url.netloc in (HOST, "github.com", "raw.githubusercontent.com"):
        return value
    return None


def project(row, repos, baselines):
    """Limit output to public evidence fields. Unknown requirements stay unknown."""
    require(isinstance(row, dict))
    repo = row.get("repo")
    require(isinstance(repo, str) and re.fullmatch(r"[a-zA-Z0-9-]+/[\w.-]+", repo)
            and repo.split("/")[1] not in (".", ".."))
    result = {key: row.get(key) for key in
              ("repo", "name", "summary", "summaryZh", "categories", "stars", "forks", "pushedAt")}
    require(all(type(result[k]) is int and result[k] >= 0 for k in ("stars", "forks")))
    require(isinstance(result["categories"], list) and
            all(isinstance(x, str) for x in result["categories"]))
    require(isinstance(result["name"], str))
    result["url"] = f"https://github.com/{repo}"
    if valid_repo(repo):
        result["historyUrl"] = f"https://{HOST}{HISTORY}{repo.lower()}.json"
    result["starGrowth"] = {}
    for window in WINDOWS:
        value = row.get("starGrowth", {}).get(window) if baselines.get(window) else None
        require(value is None or type(value) is int)
        result["starGrowth"][window] = value
    if repos:
        return result

    require(isinstance(row.get("id"), str) and re.fullmatch(r"[a-z0-9][a-z0-9._-]*", row["id"]))
    for key in ("id", "path", "commit", "license", "verifiedAt"):
        result[key] = row.get(key)
    if "needsReview" in row:
        require(type(row["needsReview"]) is bool)
        result["needsReview"] = row["needsReview"]
    for key in ("agents", "tags", "dependencies"):
        values = row.get(key)
        require(values is None or isinstance(values, list) and all(isinstance(v, str) for v in values))
        result[key] = values
    for key in ("network", "apiKey"):
        result[key] = row.get(key) if row.get(key) in REQUIREMENTS else "unknown"
    for key in ("sourceUrl", "evidenceUrl", "url"):
        result[key] = safe_link(row.get(key))
    return result


def words(text):
    text = unicodedata.normalize("NFKC", text).casefold()
    return {CANONICAL.get(word, word) for word in WORDS.findall(text)}


def score(row, query):
    title = words(" ".join((row["name"], row.get("id", ""))))
    # "Claude Code" describes compatibility, not a programming task.
    metadata = words(" ".join((row.get("tags") or []) + row["categories"]))
    # A collection name can refer to tasks that only a sibling skill performs.
    fields = ("summary", "summaryZh", "path") if "id" in row else ("summary", "summaryZh", "repo")
    if "use" in row:
        fields += ("when", "whenZh", "use", "useZh")
    full = title | metadata | words(" ".join(str(row.get(k) or "") for k in fields))
    if not query <= full:
        return None
    return 3 * len(query & title) + 2 * len(query & metadata)


def check_growth(feed, data, window, category, rows):
    """Avoid combining separate deployments during a refresh."""
    require(feed.get("updatedAt") == data["updatedAt"], "Snapshots changed during lookup. Retry.")
    period = feed["windows"][window]
    require(period["baselineAt"] == data["growthBaselines"][window], "Inconsistent baseline")
    group = period["categories"][category]
    deltas = {r["repo"]: r["starGrowth"][window] for r in rows
              if r["starGrowth"][window] is not None}
    require(group["compared"] == len(deltas) and
            {r["repo"]: r["netStars"] for r in group["gainers"]} ==
            {repo: gain for repo, gain in deltas.items() if gain > 0},
            "Inconsistent growth data. Retry.")


def check_version(data):
    require(type(data.get("version")) is int and data["version"] == 1, "Expected SkillRank API v1")


def source(path, fixture):
    return ("fixture:" if fixture else "https://" + HOST) + path


def comparison_url(items):
    if 2 <= len(items) <= 3:
        return f"https://{HOST}/skills/#compare=" + ",".join(row["id"] for row in items)
    return None


def guide_index(fixture):
    data = read_json(GUIDES, fixture)
    check_version(data)
    timestamp(data["updatedAt"])
    require(isinstance(data.get("items"), list))
    items = []
    seen = set()
    for entry in data["items"]:
        slug = entry["slug"]
        require(isinstance(slug, str) and re.fullmatch(r"[a-z0-9-]{1,80}", slug)
                and slug not in seen, "Invalid guide identifier")
        seen.add(slug)
        item = {k: entry[k] for k in ("slug", "title", "titleZh", "intro", "introZh")}
        require(all(isinstance(v, str) for v in item.values()))
        item["url"] = f"https://{HOST}/skills/guides/{slug}/"
        items.append(item)
    return {"scope": "guides", "updatedAt": data["updatedAt"], "items": items,
            "sources": [source(GUIDES, fixture)], "status": "ok" if items else "no_matches"}


def task_guide(args, index):
    # Match locally first. Only a published slug may enter a request path.
    guide = next((g for g in index["items"] if g["slug"] == args.guide), None)
    require(guide is not None, "Unknown guide. Run --guides for available slugs.")
    path = GUIDE_PATH + guide["slug"] + ".json"
    data = read_json(path, args.fixture)
    check_version(data)
    require(data["slug"] == guide["slug"] and data["updatedAt"] == index["updatedAt"],
            "Guide and directory do not match. Retry.")
    for key in ("verify", "verifyZh"):
        require(isinstance(data[key], str))
        guide[key] = data[key]
    notes = {}
    for group in data["items"]:
        for skill in group["skills"]:
            sid = skill["id"]
            require(sid not in notes and valid_repo(group["repo"]), "Invalid guide member")
            notes[sid] = {"repo": group["repo"], "use": skill["use"], "useZh": skill["useZh"]}
    for pick in data["picks"]:
        sid = pick["id"]
        require(sid in notes and "when" not in notes[sid], "Invalid guide pick")
        notes[sid].update(when=pick["when"], whenZh=pick["whenZh"])
    require(notes and all(isinstance(v, str) for note in notes.values() for v in note.values()))
    return guide, notes, path


def history(args):
    """Compare published endpoints separately from the available observation span."""
    path = HISTORY + args.history + ".json"
    data = read_json(path, args.fixture)
    check_version(data)
    repo = data.get("repo")
    require(valid_repo(repo) and repo.lower() == args.history, "Unexpected repository")
    rid = data.get("repoId")
    require(rid is None or type(rid) is int and rid > 0)
    require(data.get("scheduledIntervalHours") == 6)
    first = timestamp(data.get("firstSeenAt"))
    end = timestamp(data.get("updatedAt"))
    target = end - timedelta(days=int(args.window[:-1]))
    periods = data.get("windows")
    require(isinstance(periods, dict) and isinstance(periods.get(args.window), dict))
    period = periods[args.window]
    status = period.get("status")
    require(status in ("ok", "missing_baseline", "missing_observation")
            and "baselineAt" in period and "netStars" in period)
    net = period["netStars"]
    if status == "missing_baseline":
        require(period["baselineAt"] is None and net is None, "Unexpected partial-window gain")
        start = target
    else:
        start = timestamp(period["baselineAt"])
        require(target - GAP_LIMIT <= start <= target, "Invalid window baseline")

    raw = data.get("points")
    require(isinstance(raw, list) and raw, "Missing history points")
    points, times = [], []
    previous = None
    for row in raw:
        require(isinstance(row, dict) and "stars" in row)
        at = timestamp(row.get("at"))
        require(first <= at <= end and (previous is None or previous < at),
                "History timestamps must be ordered and unique")
        previous = at
        count = row["stars"]
        require(count is None or type(count) is int and count >= 0, "Invalid star count")
        if at >= start:
            times.append(at)
            points.append({"at": row["at"], "stars": count})
    require(times and times[-1] == end, "History is missing the latest snapshot")
    opening = points[0]["stars"] if times[0] == start else None
    closing_count = points[-1]["stars"]
    if status == "ok":
        require(type(net) is int and opening is not None and closing_count is not None
                and net == closing_count - opening, "Growth does not match window endpoints")
    elif status == "missing_observation":
        require(net is None and (opening is None or closing_count is None),
                "Inconsistent missing observation")

    # A null sample is a real site snapshot. Only missing site snapshots stretch gaps.
    samples = [p for p in points if p["stars"] is not None]
    gaps = [b - a for a, b in zip(times, times[1:])]
    result = {
        "scope": "history", "repo": repo, "repoId": rid, "window": args.window,
        "status": status, "firstSeenAt": data["firstSeenAt"], "updatedAt": data["updatedAt"],
        "baselineAt": period["baselineAt"], "netStars": net,
        "observedFrom": samples[0]["at"] if samples else None,
        "observedTo": samples[-1]["at"] if samples else None,
        "observedDelta": samples[-1]["stars"] - samples[0]["stars"] if len(samples) > 1 else None,
        "sampleCount": len(samples), "missingCount": len(points) - len(samples),
        "scheduledIntervalHours": data["scheduledIntervalHours"],
        "longGapCount": sum(gap > GAP_LIMIT for gap in gaps),
        "maxGapHours": round(max(gaps).total_seconds() / 3600, 4) if gaps else None,
        "sources": [source(path, args.fixture)],
    }
    if args.points:
        result["points"] = points
    return result


def lookup(args):
    if args.history:
        return history(args)
    if args.guides or args.guide:
        index = guide_index(args.fixture)
        if args.guides:
            return index
        guide, notes, guide_path = task_guide(args, index)
    path = RANKING if args.repos else SKILLS
    data = read_json(path, args.fixture)
    if not args.repos:
        check_version(data)
    stamp = timestamp(data["updatedAt"])
    baselines = data.get("growthBaselines", {})
    require(isinstance(baselines, dict) and isinstance(data.get("items"), list))
    for window in WINDOWS:
        baseline = baselines.get(window)
        if baseline is not None:
            target = stamp - timedelta(days=int(window[:-1]))
            require(target - GAP_LIMIT <= timestamp(baseline) <= target, "Invalid window baseline")

    rows = [project(row, args.repos, baselines) for row in data["items"]]
    key = "repo" if args.repos else "id"
    by_id = {row[key].lower(): row for row in rows}
    require(len(by_id) == len(rows), "Duplicate snapshot entries")
    sources = [path]
    output = {
        "scope": "repositories" if args.repos else "skills",
        "updatedAt": data["updatedAt"], "growthBaselines": baselines,
        "metricScope": "GitHub repository", "sources": sources,
    }
    if args.guide:
        require(index["updatedAt"] == data["updatedAt"], "Guide and skills changed. Retry.")
        require(all(sid in by_id and by_id[sid]["repo"] == note["repo"]
                    for sid, note in notes.items()), "Guide members do not match skills")
        rows = [dict(by_id[sid], **note) for sid, note in notes.items()]
        sources.extend([GUIDES, guide_path])
        output["guide"] = guide
    if args.compare:
        parts = (part.strip().lower() for group in args.compare for part in group.split(","))
        ids = list(dict.fromkeys(part for part in parts if part))
        require(1 <= len(ids) <= 20, "Compare 1 to 20 IDs")
        missing = [i for i in ids if i not in by_id]
        items = [by_id[i] for i in ids if i in by_id]
        output.update(status=("partial" if items else "no_matches") if missing else "ok",
                      missingIds=missing, items=items)
        if not args.repos:
            output["comparisonUrl"] = comparison_url(items)
    else:
        if args.category != "all":
            rows = [r for r in rows if args.category in r["categories"]]
        window = args.sort.removeprefix("growth-") if args.sort.startswith("growth-") else None
        if window and (args.fixture is None or args.fixture.is_dir()):
            check_growth(read_json(GROWTH, args.fixture), data, window, args.category, rows)
            sources.append(GROWTH)

        query = words(" ".join(args.query))
        require(not args.query or query, "Use task keywords")
        matches = []
        key_counts = dict.fromkeys(REQUIREMENTS, 0)
        for row in rows:
            if args.agent and args.agent not in (row.get("agents") or []):
                continue
            if args.network and row["network"] != args.network:
                continue
            relevance = score(row, query)
            if relevance is None:
                continue
            if args.api_key:
                key_counts[row["apiKey"]] += 1
                if row["apiKey"] != args.api_key:
                    continue
            matches.append((row, relevance))
        if args.api_key:
            output.update(apiKeyFilter=args.api_key, apiKeyCountsBeforeFilter=key_counts)
        tracked = len(matches)
        output.update(tracked=tracked, sort=args.sort, category=args.category)
        status = "ok" if tracked else "no_matches"
        if window:
            baseline = baselines.get(window)
            comparable = [r for r, _ in matches if r["starGrowth"][window] is not None]
            ranked = [dict(r, netStars=r["starGrowth"][window])
                      for r in comparable if r["starGrowth"][window] > 0]
            ranked.sort(key=lambda r: (-r["netStars"], -r["stars"], r["repo"].lower()))
            output.update(baselineAt=baseline, compared=len(comparable), gainers=len(ranked))
            if tracked and not baseline:
                status = "missing_baseline"
            elif tracked and not comparable:
                status = "no_comparable_data"
            elif tracked and not ranked:
                status = "no_positive_growth"
        else:
            def order(pair):
                row, relevance = pair
                return (-(int("when" in row) if args.sort == "relevance" else 0),
                        -(relevance if args.sort == "relevance" else row[args.sort]),
                        -row["stars"], row[key].lower())

            ranked = [r for r, _ in sorted(matches, key=order)]
        output.update(status=status, items=ranked[:args.limit])
    output["sources"] = [source(p, args.fixture) for p in sources]
    return output


def parse(argv):
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument("query", nargs="*", help="Task keywords, matched together")
    parser.add_argument("--repos", action="store_true", help="Search the broader repository ranking")
    guides = parser.add_mutually_exclusive_group()
    guides.add_argument("--guides", action="store_true", help="List available task guides")
    guides.add_argument("--guide", type=str.lower, metavar="SLUG",
                        help="Search within one task guide, prioritizing its suggested skills")
    parser.add_argument("--agent", type=str.lower, help="Exact indexed agent, e.g. codex")
    parser.add_argument("--category", choices=("all", *TOPICS))
    keys = parser.add_mutually_exclusive_group()
    keys.add_argument("--api-key", choices=REQUIREMENTS, help="Requirement label only")
    keys.add_argument("--no-api-key", dest="api_key", action="store_const", const="none")
    parser.add_argument("--network", choices=REQUIREMENTS)
    parser.add_argument("--compare", "--ids", nargs="+", metavar="ID",
                        help="Compare skill IDs in order, or OWNER/REPO names with --repos")
    sorts = parser.add_mutually_exclusive_group()
    sorts.add_argument("--sort", choices=("relevance", "stars", "forks", *("growth-" + w for w in WINDOWS)))
    sorts.add_argument("--growth", choices=WINDOWS, help="Repository net star growth")
    parser.add_argument("--limit", type=int)
    parser.add_argument("--history", metavar="OWNER/REPO", help="Read one repository's star history")
    parser.add_argument("--window", choices=WINDOWS, help="History interval (default 7d)")
    parser.add_argument("--points", action="store_true", help="Include actual history snapshots")
    parser.add_argument("--fixture", type=Path, help="Read a local JSON snapshot or site directory")
    args = parser.parse_args(argv)
    if args.guide is not None or args.guides:
        if args.fixture is not None and not args.fixture.is_dir():
            parser.error("Guide fixtures require a site directory")
        if (args.history is not None or args.repos or args.compare or args.growth
                or (args.sort or "").startswith("growth-")):
            parser.error("Task guides describe individual skills")
        if args.guides and (args.query or args.agent is not None or args.category or args.api_key
                            or args.network or args.sort or args.limit is not None):
            parser.error("Only --fixture can accompany --guides")
        if args.guide == "":
            parser.error("Use a slug from --guides")
    if args.compare and args.limit is not None:
        parser.error("--compare returns every requested match and cannot use --limit")
    if args.history is not None:
        if not valid_repo(args.history):
            parser.error("--history expects a GitHub OWNER/REPO")
        if (args.query or args.repos or args.agent is not None or args.category or args.api_key
                or args.network or args.compare or args.sort or args.growth or args.limit is not None):
            parser.error("Only --window, --points and --fixture can accompany --history")
        args.history = args.history.lower()
        args.window = args.window or "7d"
        return args
    if args.window or args.points:
        parser.error("--window and --points require --history")
    args.category = args.category or "all"
    args.limit = args.limit if args.limit is not None else 5
    if not 1 <= args.limit <= 50:
        parser.error("--limit must be 1 to 50")
    if args.growth:
        args.sort = "growth-" + args.growth
    if args.compare and (args.query or args.category != "all" or args.sort):
        parser.error("Compare exact IDs without search terms, categories or sorting")
    if args.compare and args.repos and any(not valid_repo(name.strip()) for group in args.compare
                                          for name in group.split(",") if name.strip()):
        parser.error("--repos --compare expects OWNER/REPO names. Omit --repos for skill IDs")
    if args.sort and args.sort.startswith("growth-"):
        args.repos = True
    if (args.repos or args.compare) and (args.agent or args.network or args.api_key):
        parser.error("Agent and requirement filters apply to skill searches only")
    args.sort = args.sort or ("stars" if args.repos else "relevance")
    return args


def main(argv=None):
    try:
        print(json.dumps(lookup(parse(argv)), ensure_ascii=False, allow_nan=False))
    except DataError as exc:
        print(json.dumps({"error": str(exc)}), file=sys.stderr)
        return 1
    except (OSError, http.client.HTTPException, KeyError, TypeError, ValueError,
            AttributeError, RecursionError, OverflowError):
        print('{"error":"Unable to load or validate the SkillRank snapshot"}', file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    sys.exit(main())
