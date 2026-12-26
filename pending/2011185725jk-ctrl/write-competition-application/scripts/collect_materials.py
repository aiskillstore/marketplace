"""Collect public metadata and organizer links. Imported text is never sent to providers."""
from __future__ import annotations

import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
import unicodedata
from urllib.parse import parse_qsl, unquote, urlencode, urlsplit, urlunsplit

from find_public_images import find_images
from material_providers import PROVIDERS

IMAGES = ("openverse", "commons", "nasa")
SERVICES = [*PROVIDERS, *IMAGES]
ACCESS = ("directory", "link_only", "metadata", "saved_html", "html_opened", "pdf_opened")
TEMPLATE = Path(__file__).resolve().parents[1]/"assets"/"materials.html"


def fold(value):
    """Fold width, punctuation and accents for matching, never for URLs or quotations."""
    return " ".join("".join(c if c.isalnum() else " " for c in
                            unicodedata.normalize("NFKD", value.casefold())
                            if not unicodedata.combining(c)).split())


def canonical(url):
    if not isinstance(url, str) or re.search(r"[\x00-\x20\\]", url):
        return ""
    try:
        p = urlsplit(url)
        if p.scheme != "https" or not p.hostname or p.username or p.password or p.port not in (443, None):
            return ""
        host = p.hostname
        path = p.path or "/"
        params = []
        for key, value in parse_qsl(p.query, keep_blank_values=True):
            if key.casefold() in {"token","access_token","key","signature","sig","x-amz-signature"}:
                return ""
            if not key.casefold().startswith(("utm_", "fbclid", "gclid")):
                params.append((key, value))
        if host in {"doi.org", "dx.doi.org"}:
            return "https://doi.org" + path.casefold()
        return urlunsplit(("https", host, path, urlencode(params), p.fragment))
    except ValueError:
        return ""


def combine(rows, require=(), exclude=(), min_width=0):
    """Preserve all retrieval paths. The rank only describes text overlap, never quality."""
    results, dropped = {}, Counter()
    for data in rows:
        row = dict(data)
        url = canonical(row.get("page"))
        if not url:
            dropped["invalid_url"] += 1
            continue
        title = str(row.get("title") or urlsplit(url).hostname)
        row["title"] = title
        if any(row.get(k) is not None and not isinstance(row[k], str)
               for k in ("query","kind","region","family","provider","description","author","license")):
            raise ValueError("Expected text metadata for " + title[:80])
        row["kind"] = row.get("kind") or ("image" if row.get("asset_url") else "page")
        row["provider"] = row.get("provider") or "manual"
        row["access"] = row.get("access") if row.get("access") in ACCESS else "metadata"
        if any(k in row and (not isinstance(row[k], list) or not all(isinstance(v,str) for v in row[k]))
               for k in ("aliases","languages")):
            raise ValueError("Expected arrays of names and language codes")
        text = fold(" ".join([title, str(row.get("description") or ""), str(row.get("aliases") or ""),
                              unquote(urlsplit(url).path), str(row.get("year") or "")]))
        if not all(fold(term) in text for term in require) or any(fold(term) in text for term in exclude):
            dropped["filtered"] += 1
            continue
        if min_width and row["kind"] == "image" and (row.get("width") or 0) < min_width:
            dropped["width_unknown_or_small"] += 1
            continue
        query = fold(row.get("query") or "")
        matches = [token for token in dict.fromkeys(query.split()) if token in text]
        row["matched"] = matches
        row["overlap"] = round(len(matches)/max(1, len(set(query.split()))), 2)
        row["review"] = "pending"
        # Distinct events can share one registration site. The same photo can
        # have several landing pages. Preserve both licenses and original URLs.
        identity = url
        if row["kind"] == "image":
            identity = canonical(row.get("asset_url")) or url
        elif row["access"] == "directory":
            identity += "|" + title
        row["id"] = hashlib.sha256(identity.encode()).hexdigest()[:16]
        origin = {k:row[k] for k in ("provider","query","page","access","parent","kind","retrieved_utc","title","license","license_url") if row.get(k)}
        origins = row.get("origins") or [origin]
        if identity in results:
            dropped["duplicates"] += 1
            old = results[identity]
            origins = old["origins"] + [o for o in origins if o not in old["origins"]]
            if (ACCESS.index(old["access"]), old["overlap"]) > (ACCESS.index(row["access"]), row["overlap"]):
                row, old = old, row
            for field in ("region","family","aliases","languages","description","parent","author","license","year"):
                if not row.get(field) and old.get(field):
                    row[field] = old[field]
            if row["kind"] in ("page", "directory") and old["kind"] not in ("page", "directory"):
                row["kind"] = old["kind"]
        row["origins"] = origins
        results[identity] = row
    ranked = sorted(results.values(), key=lambda r: (-ACCESS.index(r["access"]), -r["overlap"],
                                                     0 if r["kind"] == "directory" else 1, r["kind"]))
    return ranked, dict(dropped)


def query_provider(provider, query, limit):
    try:
        if provider in IMAGES:
            rows = find_images(provider, query, limit, 0)
        else:
            rows = PROVIDERS[provider](query, limit)
        stamp = datetime.now(timezone.utc).isoformat()
        return [dict(row, provider=provider, query=query, retrieved_utc=stamp) for row in rows], None
    except Exception as exc:
        return [], {"provider":provider, "query":query, "error":str(exc)[:250]}


def collect(providers, queries, limit, imports):
    errors, rows, runs = [], [], []
    for path in imports:
        content = json.loads(path.read_text(encoding="utf-8-sig"))
        if isinstance(content, dict) and "candidates" not in content and isinstance(content.get("sources"), list):
            content["candidates"] = [dict(row, page=row.get("url"), provider="manual", kind=row.get("kind", "page"))
                                     for row in content["sources"]]
        if not isinstance(content,dict) or not isinstance(content.get("candidates"),list):
            raise ValueError(f"{path.name}: expected an object with candidates[]")
        for record in content["candidates"]:
            if not isinstance(record, dict):
                raise ValueError(f"{path.name}: expected candidate objects")
            rows.append({"provider": content.get("provider") or "manual", "query": content.get("query") or "",
                         "retrieved_utc": content.get("retrieved_utc") or content.get("created_utc") or "", **record})
        errors.extend(content.get("errors", []))
    # One request per provider at a time. Preserve caller order despite response timing.
    if providers:
        with ThreadPoolExecutor(max_workers=4) as pool:
            for query in queries:
                batch = [(p, pool.submit(query_provider,p,query,limit)) for p in providers]
                for provider, job in batch:
                    hits, error = job.result()
                    runs.append({"provider":provider, "query":query, "hits":len(hits), "failed":bool(error)})
                    rows.extend(hits)
                    if error:
                        errors.append(error)
    return rows, errors, runs


def export_html(result, path):
    # Only public fields enter the portable viewer. Keep local paths, error messages
    # and any user-supplied notes out of a potentially shared file.
    fields = ("title","kind","provider","page","description","region","family","languages","aliases",
              "access","author","year","license","license_url","width","height","id","review")
    public = {"items":[{k:r[k] for k in fields if k in r} for r in result["candidates"]],
              "failures":len(result["errors"]), "date":result["created_utc"][:10]}
    for item, row in zip(public["items"], result["candidates"]):
        # Keep original-file references in exported picks, never auto-load them.
        if row.get("kind") == "image":
            for key in ("asset_url", "license_url"):
                url = canonical(row.get(key))
                if url and not any(re.search(r"token|secret|password|credential|auth|signature|api.?key|policy|expires",
                                             k, re.I) for k, _ in parse_qsl(urlsplit(url).query)):
                    item[key] = url
                else:
                    item.pop(key, None)
            if row.get("restrictions"):
                item["restrictions"] = row["restrictions"]
    payload = json.dumps(public,ensure_ascii=False).replace("<",r"\u003c").replace(">",r"\u003e").replace("&",r"\u0026")
    template = TEMPLATE.read_text(encoding="utf-8")
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(template.replace("__MATERIALS__",payload),encoding="utf-8")


def main():
    p = argparse.ArgumentParser(description="One shortlist for multiple public sources. Local imports stay local.")
    p.add_argument("--providers", choices=SERVICES, nargs="+", default=[])
    p.add_argument("--public-query", action="append", default=[], help="Repeat with a translated public query")
    p.add_argument("--include", type=Path, nargs="+", default=[], help="Existing JSON shortlist(s) or organizer page results")
    p.add_argument("--require", nargs="+", default=[], help="All terms must occur in searchable metadata")
    p.add_argument("--exclude", nargs="+", default=[], help="Drop hits containing any excluded term")
    p.add_argument("--min-width", type=int, default=0, help="When set, exclude images with unknown width too")
    p.add_argument("--limit", type=int, default=8, help="Per query and service (1-30)")
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--html", type=Path, help="Optional local bilingual shortlist")
    args = p.parse_args()
    providers = list(dict.fromkeys(args.providers))
    queries = list(dict.fromkeys(q.strip() for q in args.public_query if q.strip()))
    if bool(providers) != bool(queries) or not (args.include or providers):
        p.error("Provide --providers with --public-query, or --include for offline import")
    if not 1 <= args.limit <= 30 or len(queries) > 4 or args.min_width < 0:
        p.error("Use 1–30 hits, at most four query variants and non-negative width")
    if any(not fold(t) for t in [*args.require,*args.exclude]):
        p.error("Filter terms must contain letters or numbers")
    paths = [path.resolve() for path in (args.out, args.html) if path]
    if len(set(paths)) != len(paths) or any(path.resolve() in paths for path in args.include):
        p.error("Use different input and output paths")
    try:
        rows, errors, runs = collect(providers, queries, args.limit, args.include)
        hits, dropped = combine(rows, args.require, args.exclude, args.min_width)
        result = {"created_utc":datetime.now(timezone.utc).isoformat(),"runs":runs,"errors":errors,
                  "counts":dict(Counter(r["kind"] for r in hits)), "dropped":dropped}
        print(json.dumps(result, ensure_ascii=False))
        result["candidates"] = hits
        args.out.parent.mkdir(parents=True,exist_ok=True)
        args.out.write_text(json.dumps(result,ensure_ascii=False,indent=2), encoding="utf-8")
        if args.html:
            export_html(result, args.html)
        return 2 if not hits else (1 if errors else 0)
    except (KeyError, ValueError, TypeError, AttributeError, OSError) as exc:
        p.error(str(exc))


if __name__ == "__main__":
    raise SystemExit(main())
