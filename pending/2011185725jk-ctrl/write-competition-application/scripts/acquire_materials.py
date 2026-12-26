"""Collect real files for private local review. Job files are trusted local instructions."""
from __future__ import annotations

from collections import Counter
import hashlib
from io import BytesIO
import json
from pathlib import Path
import re
from urllib.parse import unquote, urlsplit

from PIL import Image

from auto_illustrate import fold, strings, terms
from collect_materials import canonical, collect, IMAGES
from competition_sources import CATALOG, lookup, normalized
from material_download import fetch_bytes, store_file, _public_url, _hostname
from source_files import discover
from visual_library import save_preview, sheets

IMAGE_PAGES = {"upload.wikimedia.org": {"commons.wikimedia.org"},
               "live.staticflickr.com": {"www.flickr.com", "flickr.com"},
               "images-assets.nasa.gov": {"images.nasa.gov"}}
IMAGE_HOSTS = set(IMAGE_PAGES)


def limit(job, key, default, cap):
    value = job.get(key, default)
    minimum = 1 if key in ("per_query", "max_pages") else 0
    if type(value) is not int or not minimum <= value <= cap:
        raise ValueError(f"{key} must be an integer in [{minimum}, {cap}]")
    return value


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def safe_page(value):
    try:
        return _public_url(value, {urlsplit(value).hostname}) if isinstance(value, str) and value else ""
    except (TypeError, ValueError):
        return ""


def clean(text):
    """Never copy an unsafe source link from catalog prose into an attribution or diagnostic."""
    return re.sub(r"(?i)(?:https?|file)://\S+", lambda m: safe_page(m[0]) or "[redacted]", text)


def checked(row):
    if not isinstance(row, dict):
        raise ValueError("Expected a material object")
    row = row.copy()
    for key in ("title", "caption", "description", "context", "author", "provider", "source",
                "license", "restrictions", "usage", "path"):
        value = row.get(key)
        if value is not None and not isinstance(value, str):
            raise ValueError(f"Expected text for {key}")
        if value and key != "path":
            row[key] = clean(value)
    if row.get("path") and row["path"].replace("\\", "/").startswith("//"):
        raise ValueError("Network file paths are not local sources")
    for key in ("url", "asset_url", "page", "license_url"):
        if row.get(key) and not safe_page(row[key]):
            raise ValueError("Invalid, private or signed material link")
    if row.get("year") is not None and type(row["year"]) not in (str, int):
        raise ValueError("Expected year as text or number")
    if isinstance(row.get("year"), str):
        row["year"] = clean(row["year"])
    row["tags"] = [clean(tag) for tag in strings(row.get("tags"))]
    return row


def event_pages(event):
    if not event:
        return []
    hits = lookup(read_json(CATALOG), event)
    if len(hits) != 1 or normalized(event) not in {
            normalized(s) for s in [hits[0]["name"], *hits[0]["aliases"]]}:
        return []
    row = hits[0]
    return list(dict.fromkeys([r["url"] for r in row["resources"]
                               if r["kind"] in ("archive", "examples", "brief", "template")] + [row["url"]]))


def project_terms(spec, options):
    aliases = {fold(k): [fold(x) for x in [k, *strings(v)] if fold(x)]
               for k, v in options.get("aliases", {}).items() if fold(k)}
    text = [spec.get("title", ""), spec.get("doc_title", ""), (spec.get("cover") or {}).get("title", ""),
            *strings(spec.get("keywords")), *strings(spec.get("project_keywords"))]
    for block in spec.get("blocks", []):
        text.extend([block.get("text", ""), *strings(block.get("keywords"))])
    return terms(" ".join(text), aliases), aliases


def relevance(row, keywords):
    tokens, aliases = keywords
    title = " ".join([row.get("title") or "", row.get("caption") or "", *strings(row.get("tags"))])
    description = row.get("description") or row.get("context") or ""
    return 4 * len(terms(title, aliases) & tokens) + min(8, len(terms(description, aliases) & tokens))


def issues(report, stage, reason, row=None):
    reason = (reason.strerror or "File or network error") if isinstance(reason, OSError) and reason.filename else str(reason)
    item = {"stage": stage, "reason": clean(reason)[:220]}
    if isinstance(row, dict):
        item.update(title=clean(str(row.get("title") or ""))[:160], page=safe_page(row.get("page")))
    report["issues"].append(item)


def get_bytes(row, hosts, base):
    if row.get("path"):
        path = base / row["path"]
        with path.open("rb") as stream:
            data = stream.read(25_000_001)
        if len(data) > 25_000_000:
            raise ValueError("File exceeds 25 MB")
        return data, ""
    return fetch_bytes(row["url"], hosts)


def add_file(data, out, report, role, fields, min_side=0):
    digest = hashlib.sha256(data).hexdigest()
    prior = next((r for r in report["files"] if r["sha256"] == digest), None)
    if prior:
        report["skipped"]["duplicate_content"] += 1
        prior.setdefault("other_sources", []).append({"role": role, **{k: fields.get(k, "") for k in
                                                     ("title", "page", "url", "license", "license_url")}})
        if role == prior["role"] == "image" and (prior["license"] != fields["license"]
                                                 or not fields["eligible"]):
            prior.update(eligible=False, review="conflicting_rights")
            issues(report, "image", "Duplicate content needs rights review", fields)
        return False
    item = store_file(data, out / "files" / role, role, min_side, min_side)
    path = Path(item["path"])
    item["id"] = item["sha256"][:16]
    item["path"] = path.relative_to(out.resolve()).as_posix()
    if role == "image":
        preview = out / "preview" / (item["id"] + ".jpg")
        preview.parent.mkdir(exist_ok=True)
        save_preview(data, preview)
        item["preview"] = preview.relative_to(out).as_posix()
    report["files"].append(dict(fields, **item, role=role))
    return True


def documents(job, base, out, report, keywords, offline):
    max_pages = limit(job, "max_pages", 6, 12)
    maximum = {k: limit(job, "max_" + k + "s", 2, 8) for k in ("winner", "template")}
    if not any(maximum.values()):
        return
    years = {k: set(strings(job.get(k + "_years"))) for k in maximum}
    if any(not re.fullmatch(r"(?:19|20)\d{2}", y) for group in years.values() for y in group):
        raise ValueError("Use four-digit strings for winner_years and template_years")
    rows = [(row, True) for row in job.get("documents", [])]
    pages = strings(job.get("organizer_pages"))
    if not pages and not rows:
        pages = event_pages(job.get("event"))
    hosts = {_hostname(h) for h in strings(job.get("file_hosts"))}
    if not offline:
        valid = [link for p in pages if (link := safe_page(p))]
        if len(valid) != len(pages):
            issues(report, "organizer", "Skipped invalid or signed organizer URL")
        pages = valid
        hosts.update(urlsplit(p).hostname for p in pages)
        if pages:
            try:
                found, errors = discover(pages, hosts, max_pages=max_pages)
                rows.extend((row, False) for row in found)
                for err in errors:
                    issues(report, "discovery", err["reason"])
            except (OSError, ValueError) as exc:
                issues(report, "discovery", exc)
        elif job.get("event") and not rows:
            issues(report, "organizer", "No exact catalog match. Search the organizer in its own language.")
    ranked = []
    for raw, explicit in rows:
        try:
            row = checked(raw)
            if row.get("role") not in ("template", "winner") or (not explicit and row.get("path")):
                raise ValueError("Invalid document role or source")
            ranked.append((relevance(row, keywords), row, explicit))
        except ValueError as exc:
            issues(report, "document", exc, raw)
    seen, counts, tries = set(), Counter(), Counter()
    for _, row, explicit in sorted(ranked, key=lambda r: -r[0]):
        role = row["role"]
        if counts[role] >= maximum[role] or tries[role] >= maximum[role] + 4:
            continue
        if offline and not row.get("path"):
            continue
        if years[role] and str(row.get("year", "")) not in years[role]:
            report["skipped"][role + "_year_unmatched_or_unknown"] += 1
            continue
        page = safe_page(row.get("page"))
        key = row.get("path") or safe_page(row.get("url"))
        if not key or (not row.get("path") and not page):
            issues(report, role, "Missing public URL or organizer provenance", row)
            continue
        if key in seen:
            continue
        seen.add(key)
        tries[role] += 1
        try:
            approved = hosts | ({urlsplit(page).hostname} if explicit and page else set())
            if not row.get("path"):
                _public_url(page, approved)
                _public_url(key, approved)
            data, url = get_bytes(row, approved, base)
            fields = {k: row.get(k) or "" for k in ("title", "context", "year")}
            fields.update(page=page, url=url, eligible=False, review="verify_original_and_edition")
            counts[role] += add_file(data, out, report, role, fields)
        except (OSError, ValueError) as exc:
            issues(report, role, exc, row)


def nasa_original(page):
    match = re.fullmatch(r"https://images\.nasa\.gov/details/([A-Za-z0-9_.-]+)", page)
    if not match or match[1] in {".", ".."}:
        raise ValueError("Invalid NASA item")
    data, _ = fetch_bytes("https://images-api.nasa.gov/asset/" + match[1],
                          {"images-api.nasa.gov"}, 1_000_000)
    refs = json.loads(data).get("collection", {}).get("items", [])
    for size in ("orig", "large"):
        for ref in refs:
            url = ref.get("href", "")
            if re.search(fr"~{size}\.(?:jpe?g|png|webp)$", url, re.I):
                return url
    raise ValueError("No compatible NASA original or large image")


def open_license(row):
    """Conservative screening for draft use. Source-page and event review still needed."""
    if not isinstance(row.get("license"), str) or not isinstance(row.get("author") or "", str):
        return ""
    credit = " ".join(row["license"].casefold().split())
    page = safe_page(row.get("page"))
    link = safe_page(row.get("license_url")).rstrip("/")
    if row.get("restrictions") or not page:
        return ""
    host = urlsplit(page).hostname
    if credit in ("cc0", "cc0 1.0") and link == "https://creativecommons.org/publicdomain/zero/1.0":
        return "CC0 1.0"
    if credit == "public domain" and host == "commons.wikimedia.org" and (
            not row.get("license_url") or link == "https://creativecommons.org/publicdomain/mark/1.0"):
        return "Public domain"
    version = re.fullmatch(r"https://creativecommons\.org/licenses/by/([1-4]\.0|2\.5)", link)
    if version and credit in ("by", "cc by", "cc by " + version[1]) and (row.get("author") or "").strip():
        return "CC BY " + version[1]
    return ""


def image_list(job, base, report, offline):
    queries = strings(job.get("public_queries"))
    providers = strings(job.get("providers", ["commons", "openverse"]))
    if set(providers) - set(IMAGES) or len(queries) > 6 or any(
            not q.strip() or len(q) > 120 or "://" in q for q in queries):
        raise ValueError("Use image providers and up to six short public search terms")
    imports = [base / p for p in strings(job.get("catalogs"))]
    per_query = limit(job, "per_query", 10, 30)
    rows, errors, runs = collect([] if offline else list(dict.fromkeys(providers)), queries, per_query, [])
    for path in imports:
        try:
            if path.stat().st_size > 15_000_000:
                raise ValueError("Catalog over 15 MB")
            hits, failures, _ = collect([], [], per_query, [path])
            rows.extend(hits)
            errors.extend(failures)
        except (OSError, ValueError, TypeError, AttributeError):
            issues(report, "catalog", "Could not load local catalog")
    report["searches"] = runs
    for err in errors:
        issues(report, "search", err.get("error", "Catalog unavailable") if isinstance(err, dict) else "Catalog error")
    for row in job.get("images", []):
        yield row, True
    for row in rows:
        if isinstance(row, dict) and row.get("kind") == "image":
            # Imported catalogs never authorize opening local paths or changing scope.
            public = {key: row.get(key) for key in ("title", "description", "page", "asset_url",
                      "provider", "author", "license", "license_url", "restrictions", "width", "height", "origins")}
            yield public, False


def rights(row):
    """Treat CC BY provider aliases alike, retaining incompatible version and restriction signals."""
    credit = (row.get("license") or "").strip().casefold()
    if row.get("restrictions"):
        return "restricted"
    if credit in {"by", "cc by"}:
        match = re.fullmatch(r"https://creativecommons\.org/licenses/by/([1-4]\.0|2\.5)/?",
                             safe_page(row.get("license_url")))
        return "cc by " + match[1] if match else ""
    if credit in {"pdm", "public domain"}:
        return "public domain"
    return "cc0 1.0" if credit == "cc0" else credit


def catalog_pair(page, url, extra):
    """An imported catalog cannot pair a license from one service with a different host."""
    host = urlsplit(url).hostname
    if host in extra:
        return True
    origin = urlsplit(page)
    if origin.hostname not in IMAGE_PAGES.get(host, ()):
        return False
    if host == "upload.wikimedia.org" and origin.path.startswith("/wiki/File:"):
        name = unquote(origin.path.removeprefix("/wiki/File:")).replace(" ", "_")
        return name == unquote(urlsplit(url).path.rsplit("/", 1)[-1]).replace(" ", "_")
    return True


def images(job, base, out, report, keywords, offline):
    limit(job, "per_query", 10, 30)
    maximum = limit(job, "max_images", 8, 24)
    if not maximum:
        return
    short = limit(job, "short_edge", 900, 8000)
    long = limit(job, "long_edge", 1600, 16000)
    extra = {_hostname(h) for h in strings(job.get("image_hosts"))}
    hosts = IMAGE_HOSTS | extra
    skipped = report["skipped"]
    ranked, claims = [], {}
    for raw, explicit in image_list(job, base, report, offline):
        try:
            row = checked(raw)
            if any(v is not None and (type(v) is not int or v < 1)
                   for v in (row.get("width"), row.get("height"))):
                raise ValueError("Invalid original image dimensions")
            if row.get("usage", "background") not in ("project", "diagram", "background"):
                raise ValueError("Invalid image usage")
        except ValueError as exc:
            issues(report, "image", exc, raw)
            continue
        local = bool(row.get("path"))
        if offline and not local:
            continue
        page = safe_page(row.get("page"))
        if not local and not page:
            skipped["missing_source"] += 1
            continue
        url = safe_page(row.get("asset_url") or row.get("url"))
        if url and (urlsplit(url).hostname not in hosts or (not explicit and not catalog_pair(page, url, extra))):
            skipped["unapproved_image_host"] += 1
            continue
        if url and re.search(r"\.(?:svg|gif|tiff?|pdf|mp4)$", urlsplit(url).path, re.I):
            skipped["unsupported_format"] += 1
            continue
        license_name = open_license(row)
        cleared = explicit and row.get("cleared") is True and bool((row.get("source") or "").strip())
        key = row.get("path") or canonical(url) or page
        labels = claims.setdefault(key, set())
        labels.add(rights(row))
        origins = row.get("origins") or []
        if isinstance(origins, list):
            for origin in origins:
                if isinstance(origin, dict) and isinstance(origin.get("license"), str):
                    labels.add(rights(origin))
        labels.discard("")
        if not license_name and not cleared and not (local or explicit or job.get("review_images") is True):
            skipped["needs_rights_review"] += 1
            continue
        score = relevance(row, keywords)
        if not score and not explicit and keywords[0]:
            skipped["off_topic"] += 1
            continue
        dimensions = [v for v in (row.get("width"), row.get("height")) if type(v) is int and v > 0]
        if len(dimensions) == 2 and (min(dimensions) < short or max(dimensions) < long):
            skipped["small_catalog_size"] += 1
            continue
        ranked.append(((explicit, bool(cleared or license_name), score, max(dimensions, default=0)),
                       row, url, page, license_name, cleared, key))
    seen, count, tries = set(), 0, 0
    for rank, row, url, page, license_name, cleared, key in sorted(ranked, key=lambda r: r[0], reverse=True):
        if count >= maximum or tries >= min(36, 2 * maximum + 5):
            break
        if key in seen:
            skipped["duplicate_url"] += 1
            continue
        seen.add(key)
        conflict = len(claims[key]) > 1
        if conflict:
            issues(report, "image", "Conflicting licenses. Verify the original source.", row)
            if not (explicit or job.get("review_images") is True):
                skipped["conflicting_rights"] += 1
                continue
        tries += 1
        try:
            if not url and not row.get("path"):
                if row.get("provider") != "nasa":
                    raise ValueError("No public original file")
                url = nasa_original(page)
            data, final = get_bytes(dict(row, url=url), hosts, base)
            fields = {k: row.get(k) or "" for k in ("title", "caption", "description", "author", "provider")}
            source = row.get("source") if cleared else " · ".join(filter(None, [
                " ".join(fields["author"].split()), license_name or row.get("license")]))
            for ref in (page, safe_page(row.get("license_url"))):
                if ref and ref not in source:
                    source = " · ".join(filter(None, [source, ref]))
            usage = row.get("usage", "background")
            if usage == "project" and (final or not cleared):
                usage = "background"
            fields.update(license=license_name or row.get("license") or "",
                          license_url=safe_page(row.get("license_url")), source=source,
                          page=page, url=final, usage=usage, tags=strings(row.get("tags")),
                          eligible=bool(cleared or license_name) and not conflict and row.get("exclude") is not True,
                          review="cleared_by_job" if cleared else "check_source_and_context", relevance=rank[2])
            if conflict:
                fields["review"] = "conflicting_rights"
            # Read actual dimensions before saving. Orientation never disqualifies a portrait.
            with Image.open(BytesIO(data), formats=["JPEG", "PNG", "WEBP"]) as image:
                if max(image.size) < long:
                    raise ValueError("Original below long-edge requirement")
            count += add_file(data, out, report, "image", fields, short)
        except (OSError, ValueError, TypeError, AttributeError, Image.DecompressionBombError) as exc:
            issues(report, "image", exc, row)
    items = [r for r in report["files"] if r["role"] == "image"]
    report["outputs"].extend(sheets(out, items, "contact"))


def acquire(job, base, out, report, spec, offline):
    report["skipped"] = Counter()
    keywords = project_terms(spec, job.get("layout", {}))
    documents(job, base, out, report, keywords, offline)
    images(job, base, out, report, keywords, offline)
