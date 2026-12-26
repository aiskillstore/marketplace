"""Query Openverse, Wikimedia Commons or NASA for public illustration candidates. No input file access."""
import argparse
from datetime import datetime, timezone
import html
import json
from pathlib import Path
import re
from urllib.parse import quote, urlencode
from urllib.request import Request, urlopen

ENDPOINT = "https://commons.wikimedia.org/w/api.php"
AGENT = "CompetitionApplication/7.0 (https://github.com/2011185725jk-ctrl/write-competition-application)"


def candidates(payload, min_width):
    if "error" in payload:
        raise ValueError(payload["error"].get("info", "Commons API error"))
    rows = []
    for page in payload.get("query", {}).get("pages", []):
        for info in page.get("imageinfo", []):
            if info.get("width", 0) < min_width or not info.get("mime", "").startswith("image/"):
                continue
            meta = info.get("extmetadata", {})

            def plain(key):
                raw = meta.get(key, {}).get("value", "")
                return html.unescape(re.sub("<[^>]*>", "", raw)).strip()

            rows.append({"title": page["title"], "rank": page.get("index", 0),
                         "page": info["descriptionurl"], "asset_url": info["url"],
                         "width": info["width"], "height": info["height"],
                         "author": plain("Artist"), "credit": plain("Credit"),
                         "license": plain("LicenseShortName"), "license_url": plain("LicenseUrl"),
                         "restrictions": plain("Restrictions"), "description": plain("ImageDescription")[:500],
                         "review": "pending"})
    return sorted(rows, key=lambda r: r["rank"])


def openverse(payload, min_width):
    rows = []
    for index, item in enumerate(payload["results"], 1):
        if item.get("mature") or (item.get("width") or 0) < min_width or not item.get("url"):
            continue
        rows.append({"title": item.get("title"), "rank": index, "page": (item.get("foreign_landing_url") or item.get("detail_url")),
                     "asset_url": item["url"], "width": item.get("width"), "height": item.get("height"),
                     "description": " ".join(tag.get("name", "") for tag in (item.get("tags") or []))[:500],
                     "author": item.get("creator"), "credit": item.get("attribution"),
                     "license": item.get("license"), "license_url": item.get("license_url"),
                     "review": "pending"})
    return rows


def nasa(payload, min_width):
    """NASA search reports preview URLs but often no original dimensions."""
    rows = []
    for index, item in enumerate(payload["collection"]["items"], 1):
        if not item.get("data"):
            continue
        meta = item["data"][0]
        if meta.get("media_type") != "image" or not meta.get("nasa_id"):
            continue
        ident = quote(meta["nasa_id"], safe="")
        rows.append({"title": meta.get("title"), "rank": index,
                     "page": "https://images.nasa.gov/details/" + ident,
                     "author": meta.get("photographer") or meta.get("center", ""),
                     "year": meta.get("date_created", "")[:4],
                     "description": (meta.get("description") or "")[:500],
                     "license": "", "review": "pending",
                     "restrictions": "Check image credit, NASA guidelines and third-party rights.",
                     "width": None, "height": None})
    return rows


def find_images(provider, query, limit=12, min_width=800):
    params = {"action": "query", "format": "json", "formatversion": 2, "generator": "search",
              "gsrnamespace": 6, "gsrsearch": query, "gsrlimit": limit,
              "prop": "imageinfo", "iiprop": "url|mime|size|extmetadata",
              "iiextmetadatafilter": "Artist|Credit|LicenseShortName|LicenseUrl|Restrictions|ImageDescription"}
    endpoint, parse = ENDPOINT, candidates
    if provider == "openverse":
        endpoint, parse = "https://api.openverse.org/v1/images/", openverse
        params = {"q": query, "page_size": limit}
    elif provider == "nasa":
        endpoint, parse = "https://images-api.nasa.gov/search", nasa
        params = {"q": query, "media_type": "image", "page_size": limit}
    elif provider != "commons":
        raise ValueError(f"Unknown image provider: {provider}")
    request = Request(endpoint + "?" + urlencode(params), headers={"User-Agent": AGENT})
    with urlopen(request, timeout=15) as response:
        data = response.read(5_000_001)
        if len(data) > 5_000_000:
            raise ValueError("Oversized image catalog response")
        rows = parse(json.loads(data), min_width)
    for row in rows:
        row["kind"] = "image"
        if not row.get("width"):
            row["size_review"] = "unknown"
    return rows[:limit]


def main():
    parser = argparse.ArgumentParser(description="仅向所选公开图库 发送公开关键词，返回候选图来源及许可线索")
    parser.add_argument("--provider", choices=("openverse", "commons", "nasa"), default="openverse")
    parser.add_argument("--public-query", required=True, help="公开搜索词，不得含未公开项目细节")
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--limit", type=int, default=12, choices=range(1, 31))
    parser.add_argument("--min-width", type=int, default=800)
    args = parser.parse_args()
    try:
        rows = find_images(args.provider, args.public_query, args.limit, args.min_width)
    except (OSError, ValueError, KeyError, TypeError, IndexError) as exc:
        parser.exit(2, f"本次检索失败，勿复用旧结果。可改查来源站点：{exc}\n")
    result = {"provider": args.provider, "query": args.public_query, "retrieved_utc": datetime.now(timezone.utc).isoformat(),
              "candidates": rows, "note": "逐张查看原页、授权和画面再决定是否采用。只能作外部说明图。"}
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"{len(rows)} candidates -> {args.out}")


if __name__ == "__main__":
    main()
