"""Private, incremental competition library. All network inputs come from trusted source files."""
from __future__ import annotations

import argparse
from collections import Counter
from contextlib import closing
from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path
import re
import sqlite3

from acquire_materials import add_file, checked, issues, read_json, safe_page
from auto_illustrate import fold, strings
from case_catalog_ui import write_catalog
from case_match import body_terms, rank, readable_terms
from entry_strategy import ROUTES, checked_record, material_kind
from material_download import fetch_bytes
from source_files import discover
from winner_profile import profile
from case_study import SUPPORT, guide_path, reviewed_span, save_selected, study, write_study


PACK = Path(__file__).resolve().parents[1] / "references" / "case-sources.json"
DB = "cases.sqlite3"
KINDS = {*SUPPORT, "fulltext", "showcase", "award_list", "related", "unknown"}
POLICIES = ("kind", "proof_type", "country", "school", "verified", "level", "family", "award", "event", "track", "year", "checked_on",
            "proof_url", "locator", "sha256", "topics", "visual_checks")
LIMIT = 25_000_000


def encode(obj):
    return json.dumps(obj, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


def digest(data):
    return sha256(data).hexdigest()


def key_for(row):
    if row.get("key"):
        if not re.fullmatch(r"[A-Za-z0-9._-]{2,96}", row["key"]):
            raise ValueError("Use a stable source key with letters, digits, dots or hyphens")
        return row["key"]
    fields = ["event", "year", "title", "school"]
    if row.get("kind") in SUPPORT:
        fields.append("kind")
    return digest(encode([fold(str(row.get(k, ""))) for k in fields]).encode())[:24]


def connection(root, create=False):
    if not create and not (root / DB).is_file():
        raise ValueError("Case library missing. Run case_library.py sync first.")
    root.mkdir(parents=True, exist_ok=True)
    if (root / DB).is_symlink():
        raise ValueError("Database may not be a symlink")
    db = sqlite3.connect(root / DB, timeout=15)
    db.executescript("""
    CREATE TABLE IF NOT EXISTS cases (id TEXT PRIMARY KEY, data TEXT NOT NULL, updated TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS history (id TEXT, data TEXT, replaced TEXT);
    CREATE TABLE IF NOT EXISTS sources (id TEXT PRIMARY KEY, fingerprint TEXT, sha TEXT, path TEXT, checked TEXT);
    """)
    return db


def records(root):
    with closing(connection(root)) as db:
        return [json.loads(data) for data, in db.execute("SELECT data FROM cases ORDER BY id")]


def read_original(root, path, expected=""):
    file = (root / path).resolve()
    if not file.is_relative_to(root.resolve()) or not file.is_file():
        raise ValueError("Missing or non-local source file")
    with file.open("rb") as stream:
        data = stream.read(LIMIT+1)
    if len(data) > LIMIT or (expected and digest(data) != expected):
        raise ValueError("Changed or oversized file. Check the original again.")
    return data


def public(row):
    return {k: v for k, v in row.items() if not k.startswith("_")}


def status(row):
    return (3 if row.get("eligible") or row.get("study_ready") else 2 if row["kind"] == "showcase" and row.get("verified")
            else 1 if row.get("path") else 0)


def save_row(db, row, stamp):
    """Keep one active revision. A lead never overwrites a verified work."""
    key = row["id"]
    old = db.execute("SELECT data FROM cases WHERE id=?", (key,)).fetchone()
    data = encode(row)
    if row.get("sha256"):
        # A host-page candidate may later arrive as a checked full entry with a new key.
        prior = db.execute("SELECT id,data FROM cases WHERE id!=? AND json_extract(data,'$.sha256')=?",
                           (key, row["sha256"])).fetchall()
        if any(status(json.loads(previous)) == 3 for _, previous in prior):
            return "duplicate"
        if status(row) == 3:
            for other, previous in prior:
                db.execute("INSERT INTO history VALUES(?,?,?)", (other, previous, stamp))
                db.execute("DELETE FROM cases WHERE id=?", (other,))
    if old:
        previous = json.loads(old[0])
        if data == old[0]:
            return "unchanged"
        if status(row) < status(previous):
            return "kept_verified"
        db.execute("INSERT INTO history VALUES(?,?,?)", (key, old[0], stamp))
    db.execute("INSERT OR REPLACE INTO cases VALUES(?,?,?)", (key, data, stamp))
    return "updated" if old else "added"


def metadata(raw):
    src = checked(raw)
    if src.get("kind", "unknown") not in KINDS or src.get("family") not in ROUTES:
        raise ValueError("Unknown material kind or writing family")
    for field in ("title", "event"):
        if not isinstance(src.get(field), str) or not src[field].strip():
            raise ValueError("Every case needs a title and event")
    if src.get("year") and not re.fullmatch(r"\d{4}", str(src["year"])):
        raise ValueError("Use a four-digit edition year")
    if src.get("proof_url") and not safe_page(src["proof_url"]):
        raise ValueError("Invalid proof link")
    row = {k: str(src.get(k) or "")[:650] for k in
           ("title", "event", "track", "country", "school", "family", "year", "level", "award", "locator",
            "checked_on", "summary", "provider", "proof_type")}
    row.update(id=key_for(src), kind=src.get("kind", "unknown"), topics=strings(src.get("topics")),
               page=safe_page(src.get("page")), proof_url=safe_page(src.get("proof_url")),
               url=safe_page(src.get("url")), eligible=False, verified=False)
    return row


def make_record(root, raw, stored=None):
    row = metadata(raw)
    if stored:
        file = Path(stored["path"])
        # Use the format validated from source bytes, never a manifest extension.
        if "kind" not in raw and raw.get("verified") is True:
            row["kind"] = material_kind(raw, stored["format"])
        if row["kind"] in SUPPORT or stored["format"] == "pptx":
            if stored["format"] == "pptx" and row["kind"] != "deck":
                row["kind"] = "unknown"
            kind = row["kind"] if row["kind"] in SUPPORT else "deck"
            if (kind == "deck" and stored["format"] not in {"pdf", "pptx"}
                    or kind == "excerpt" and stored["format"] != "pdf"
                    or kind == "speech" and stored["format"] != "txt"):
                raise ValueError("Inconsistent case material format")
            info = study(file, kind, raw.get("span"))
            row.update(path=file.relative_to(root).as_posix(), sha256=stored["sha256"],
                       format=stored["format"], pages=info.get("slides", info.get("pages", stored.get("pages"))),
                       _text=info.get("text_sha256"), reasons=info["reasons"], _terms=info.get("terms", []))
            if raw.get("span"):
                row.update(source_sha256=raw["sha256"], span=raw["span"])
            binding = dict(row, sha256=row.get("source_sha256", row["sha256"]))
            row["verified"] = row["kind"] in SUPPORT and checked_record(raw, binding)
            row["study_ready"] = row["verified"] and info["usable"]
            if row["study_ready"]:
                row.update(notes=guide_path(row), _study=info)
            elif not row["verified"]:
                row["kind"] = "unknown"
            return row
        if stored["format"] not in {"pdf", "docx"}:
            raise ValueError("Case study requires a PDF or DOCX")
        info = profile(file)
        row.update(path=file.relative_to(root).as_posix(), sha256=stored["sha256"],
                   format=stored["format"], pages=stored.get("pages"), _text=info.get("text_sha256"),
                   reasons=info["reasons"], _terms=body_terms(file) if info["usable"] else [])
        row["verified"] = checked_record(raw, row)
        row["eligible"] = row["verified"] and row["kind"] == "fulltext" and info["usable"]
        if not info["usable"] or (row["kind"] == "fulltext" and not row["verified"]):
            row["kind"] = "unknown"
        if row["eligible"] and raw.get("visual_checks"):
            from entry_strategy import confirm_visuals
            confirm_visuals(info, raw)
            row["visual_checks"] = raw["visual_checks"]
    elif row["kind"] in {*SUPPORT, "fulltext"}:
        row["kind"] = "unknown"
    elif row["kind"] == "showcase":
        row["verified"] = bool(raw.get("verified") is True and row["proof_url"] and row["locator"]
                               and row["award"] and row["page"] and row["checked_on"])
    return row


def cache_file(db, root, raw, base, offline, refresh, stamp):
    """Check old bytes before reuse. Changing a remote file never inherits the old verification."""
    key = key_for(raw)
    fingerprint = digest(encode({k: raw.get(k) for k in ("url", "sha256", "layout")}).encode())
    if reviewed_span(raw):
        fingerprint = digest(encode([fingerprint, raw["kind"], raw["span"]]).encode())
    cached = db.execute("SELECT fingerprint,sha,path FROM sources WHERE id=?", (key,)).fetchone()
    if raw.get("path"):
        data = read_original(base, raw["path"])
    elif cached and cached[0] == fingerprint and (offline or not refresh):
        data = read_original(root, cached[2], cached[1])
        if raw.get("span"):
            path = root / cached[2]
            return data, {"format": path.suffix[1:], "sha256": cached[1], "path": str(path)}
    elif offline:
        raise ValueError("No matching local cache in offline mode")
    else:
        from urllib.parse import urlsplit
        page = safe_page(raw.get("page"))
        if not page:
            raise ValueError("Provide a public source page for every URL")
        hosts = {urlsplit(page).hostname, *strings(raw.get("file_hosts"))}
        if raw.get("span") and raw.get("kind") == "excerpt" and raw.get("sha256"):
            data, _ = fetch_bytes(raw["url"], hosts, max_bytes=32_000_000)
        else:
            data, _ = fetch_bytes(raw["url"], hosts)
    if raw.get("sha256") and digest(data) != raw["sha256"]:
        raise ValueError("Source digest changed. Verify the edition, award and current bytes.")
    folder = root / ("rosters" if raw.get("layout") else "originals")
    if folder.is_symlink():
        raise ValueError("Library subfolders must be local")
    stored = save_selected(data, folder, raw)
    db.execute("INSERT OR REPLACE INTO sources VALUES(?,?,?,?,?)",
               (key, fingerprint, stored["sha256"], Path(stored["path"]).relative_to(root).as_posix(), stamp))
    return data, stored


def index_roster(db, raw, data, stored, stamp):
    from cn_rosters import extract
    if not raw.get("sha256") or stored["format"] != "pdf":
        raise ValueError("A roster parser must be bound to the checked PDF digest")
    hits = extract(data, raw["layout"])
    if not hits:
        raise ValueError("No valid award rows. Check this PDF layout.")
    counts = Counter()
    for item in hits:
        fields = {k: item[k] for k in ("title", "school", "track", "award", "locator") if item.get(k)}
        source = dict(raw, **fields, kind="award_list", proof_url=raw["url"])
        source.pop("key")
        row = metadata(source)
        row["roster"] = raw["key"]
        # These are title leads, not eligible text. Never import participant names.
        counts[save_row(db, row, stamp)] += 1
    return counts


def discover_rows(config, offline, errors):
    """Additional channels always enter a review queue. Metadata never grants an award."""
    if offline:
        return
    from urllib.parse import urlsplit
    from case_public_sources import discover_public
    yield from discover_public(config, errors)
    for group in config.get("organizers", []):
        try:
            pages = strings(group["pages"])
            if not all(safe_page(page) for page in pages):
                raise ValueError("Invalid organizer source")
            hosts = {urlsplit(page).hostname for page in pages} | set(strings(group.get("file_hosts")))
            docs, issues = discover(pages, hosts, max_pages=group.get("max_pages", 4))
            errors.extend(issues)
            for doc in docs:
                if doc["role"] == "winner":
                    yield {**group, **doc, "kind": "unknown", "provider": "organizer",
                           "key": "host-" + digest(doc["url"].encode())[:20], "file_hosts": sorted(hosts)}
        except (OSError, ValueError, KeyError) as exc:
            errors.append({"stage": "organizer", "reason": str(exc)[:180]})
    for search in config.get("searches", []):
        from case_channels import search as query, DOWNLOAD_HOSTS
        for provider in strings(search.get("providers")):
            try:
                for hit in query(provider, search["public_query"], search.get("limit", 3)):
                    if urlsplit(hit["url"]).hostname not in DOWNLOAD_HOSTS[provider]:
                        continue
                    yield {"event": search["event"], "family": search["family"], "kind": "related",
                           "provider": provider, "title": hit["title"], "url": hit["url"], "page": hit["page"],
                           "key": "repo-" + digest(hit["url"].encode())[:20],
                           "file_hosts": sorted(DOWNLOAD_HOSTS[provider])}
            except (ValueError, OSError, KeyError) as exc:
                errors.append({"stage": provider, "reason": str(exc)[:180]})


def render_catalog(root, language="zh"):
    rows = records(root)
    rows.sort(key=lambda r: (-status(r), -int(r["year"] or 0), r["title"]))
    with closing(connection(root)) as db:
        files = dict(db.execute("SELECT id,path FROM sources"))
    for row in rows:
        if row.get("roster") in files:
            row["path"] = files[row["roster"]]
    write_catalog(root, rows, language)
    return {"records": len(rows), "by_kind": dict(Counter(r["kind"] for r in rows)),
            "eligible": sum(1 for r in rows if r["eligible"]),
            "study_ready": dict(Counter(r["kind"] for r in rows if r.get("study_ready"))),
            "report_excerpts": sum(1 for r in rows if r.get("report_sha256"))}


def sync(root, config, base, *, offline=False, refresh=False, language="zh"):
    root, base = root.resolve(), base.resolve()
    stamp = datetime.now(timezone.utc).isoformat()
    errors, counts, reports, gaps = [], Counter(), {}, []
    sources = list(config.get("cases", [])) + list(config.get("rosters", []))
    limit = config.get("max_discovered", 12)
    if type(limit) is not int or not 0 <= limit <= 50:
        raise ValueError("max_discovered must be 0..50")
    if limit and not offline and any(config.get(k) for k in ("organizers", "searches", "repositories", "articles")):
        # Existing links must not exhaust the budget before a new paper is reached.
        seen = {safe_page(r.get("url")) for r in sources if isinstance(r, dict)}
        if (root / DB).exists():
            seen.update(r["url"] for r in records(root) if status(r) == 3 or not refresh)
        for found in discover_rows(config, offline, errors):
            url = safe_page(found["url"])
            if not url or url in seen:
                continue
            sources.append(found)
            seen.add(url)
            limit -= 1
            if limit <= 0:
                break
    with closing(connection(root, create=True)) as db:
        for raw in sources:
            if not isinstance(raw, dict):
                errors.append({"stage": "source", "reason": "Expected a case object"})
                continue
            try:
                with db:
                    # Validate provenance URLs before requesting any file.
                    if not raw.get("layout"):
                        metadata(raw)
                    if raw.get("url") or raw.get("path"):
                        data, stored = cache_file(db, root, raw, base, offline, refresh, stamp)
                        if raw.get("layout"):
                            counts.update(index_roster(db, raw, data, stored, stamp))
                            continue
                        row = make_record(root, raw, stored)
                    else:
                        row = make_record(root, raw)
                        if raw.get("report_sha256"):
                            from case_reports import report_file
                            try:
                                report_file(root, row, raw["report_sha256"], reports, offline, refresh,
                                            raw.get("report_sections"))
                            except (ValueError, OSError) as exc:
                                gaps.append({"id": row["id"], "reason": str(exc)[:150]})
                                if not offline:
                                    try:
                                        report_file(root, row, raw["report_sha256"], reports, True, False)
                                    except (ValueError, OSError):
                                        pass
                    # A rejected duplicate must never overwrite the accepted work's guide.
                    info = row.pop("_study", None)
                    change = save_row(db, row, stamp)
                    if info is not None and change in {"added", "updated", "unchanged"}:
                        write_study(root, row, info)
                    counts[change] += 1
            except (ValueError, TypeError, OSError, RuntimeError, KeyError) as exc:
                errors.append({"stage": "source", "key": str(raw.get("key", ""))[:90], "reason": str(exc)[:180]})
    result = {"time": stamp, "changes": dict(counts), "errors": errors, "report_gaps": gaps,
              **render_catalog(root, language)}
    (root / "last-sync.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    return result


def match_library(root, job, spec, options):
    top = options.get("top_k", 3)
    if type(top) is not int or not 1 <= top <= 5:
        raise ValueError("top_k must be 1..5")
    family, rows = rank(records(root), job, spec, options)
    selected, supplements, leads, seen = [], [], [], set()
    def project(row):
        return tuple(fold(row.get(k, "")).replace(" ", "") for k in ("event", "year", "school", "title"))
    enriched = {project(r) for r in rows if r["verified"]}
    for row in rows:
        if row["kind"] == "award_list" and project(row) in enriched:
            continue
        identity = row.get("_text") or row.get("sha256") or row["id"]
        if row["selected_for_learning"]:
            if identity not in seen and len(selected) < top:
                selected.append(public(row))
                seen.add(identity)
        elif row.get("selected_for_study"):
            if identity not in seen and len(supplements) < top:
                supplements.append(public(row))
                seen.add(identity)
        elif len(leads) < 15 and identity not in seen:
            item = public(row)
            if row["kind"] in {"showcase", "award_list"} and row.get("school"):
                # Use only published roster fields, never private project text.
                title = re.sub(r'["“”\r\n]', "", row["title"])[:90]
                item["public_queries"] = [f'"{title}" "{row["school"]}" filetype:pdf',
                                          f'"{title}" site:edu.cn 项目书 OR 论文 OR 计划书']
            leads.append(item)
            seen.add(identity)
    for item in selected + supplements + leads:
        item["matched"] = readable_terms(item, spec, options)
    return {"family": family, "fulltext": selected, "supplements": supplements,
            "leads": leads, "hits": len(rows)}


def attach_library(root, job, spec, options, out, report):
    """Copy only verified, comparable bytes into this run. No web search on project content."""
    result = match_library(root, job, spec, options)
    config = job.setdefault("learning", {})
    config.setdefault("verified_samples", [])
    if config.get("family", "auto") == "auto":
        config["family"] = result["family"]
    for row in result["fulltext"]:
        data = read_original(root, row["path"], row["sha256"])
        if any(r["sha256"] == row["sha256"] and r["role"] != "winner" for r in report["files"]):
            raise ValueError("One file cannot be both a winner and another material type")
        if not any(r["sha256"] == row["sha256"] for r in report["files"]):
            add_file(data, out, report, "winner", {k: row[k] for k in ("title", "page", "url", "year")})
        if not any(r.get("sha256") == row["sha256"] for r in config["verified_samples"]):
            config["verified_samples"].append({k: row[k] for k in POLICIES if k in row})
        row["path"] = next(r["path"] for r in report["files"] if r["sha256"] == row["sha256"])
    for row in result["supplements"]:
        data = read_original(root, row["path"], row["sha256"])
        base = out / "study"
        base.mkdir(exist_ok=True)
        dest = base / Path(row["path"]).name
        with dest.open("xb") as stream:
            stream.write(data)
        row["path"] = dest.relative_to(out).as_posix()
        row["notes"] = write_study(out, row, study(dest, row["kind"], row.get("span")))
    for row in result["leads"]:
        row.pop("notes", None)
        if row.get("report_sha256"):
            content = read_original(root, row["path"], row["report_sha256"])
            dest = out / "reports" / (row["report_sha256"] + ".txt")
            dest.parent.mkdir(exist_ok=True)
            if not dest.exists():
                dest.write_bytes(content)
            row["path"] = dest.relative_to(out).as_posix()
        else:
            row.pop("path", None)
    (out / "case-matches.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    write_catalog(out, result["fulltext"] + result["supplements"] + result["leads"], report["language"], matches=True)
    report["outputs"].extend(["case-matches.html", "case-matches.json"])
    report["case_matches"] = {k: [r["id"] for r in result[k]] for k in ("fulltext", "supplements", "leads")}


def ingest_run(root, run_dir, job, manifest=None):
    """Learn only from verified original work in a prior private run, never from generated drafts."""
    original = manifest if manifest is not None else read_json(run_dir / "manifest.json")
    existing = {r.get("source_sha256", r.get("sha256")) for r in records(root)
                if status(r) == 3} if (root / DB).exists() else set()
    known = False
    checks = {r["sha256"]: r for r in (job.get("learning") or {}).get("verified_samples", [])}
    entries = []
    for item in original["files"]:
        check = checks.get(item["sha256"])
        if item["role"] != "winner" or not checked_record(check, item):
            continue
        known = True
        if item["sha256"] in existing:
            continue
        path = (run_dir / item["path"]).resolve()
        if not path.is_relative_to(run_dir.resolve() / "files" / "winner"):
            raise ValueError("Expected a verified winner path")
        if "kind" in check and check["kind"] not in {*SUPPORT, "fulltext"}:
            continue
        entries.append({**check, "page": item.get("page", ""),
                        "title": item["title"], "path": item["path"]})
    if not entries:
        if known or manifest is not None:
            return {"changes": {}, "errors": []}
        raise ValueError("No verified full entries in this run")
    return sync(root, {"cases": entries}, run_dir, offline=True)


def package(pack):
    if pack not in {"all", "china", "global"}:
        raise ValueError("Unknown pack")
    content = read_json(PACK)
    if pack != "all":
        for key in ("cases", "rosters"):
            content[key] = [r for r in content[key] if (r["country"] == "CN") == (pack == "china")]
    return content


def use_library(job, base, spec, out, report, local_only):
    options = job.get("case_library", {})
    if options is False or job.get("learning") is False:
        return ""
    if not isinstance(options, dict):
        raise ValueError("case_library needs a configuration object or false")
    location = options.get("path", "case-library")
    if not isinstance(location, str) or not location or location.replace("\\", "/").startswith("//"):
        raise ValueError("Expected a local case library path")
    root = (base / location).resolve()
    if "case_library" not in job and not (root / DB).is_file():
        return ""
    days = options.get("update_after_days")
    if days is not None and (type(days) is not int or not 0 <= days <= 3650):
        raise ValueError("update_after_days must be a number from 0 to 3650")
    # Freshness is tracked separately for each source configuration. Offline runs,
    # auto-ingest and one-off imports never postpone the next online refresh.
    if days is not None and not local_only:
        source = options.get("source")
        path = (base / source).resolve() if source else PACK
        bundle = read_json(path) if source else package(options.get("pack", "all"))
        marker = root / ("refresh-" + digest(encode(bundle).encode())[:20] + ".json")
        age = ((datetime.now(timezone.utc) - datetime.fromisoformat(read_json(marker)["time"])).days
               if marker.is_file() else None)
        if age is None or age >= days or age < 0 or not (root / DB).exists():
            state = sync(root, bundle, path.parent, refresh=True, language=report["language"])
            report["library_sync"] = state
            if state["errors"] or state["report_gaps"]:
                issues(report, "case_library", "Partial refresh. Check library_sync for failures and cached reports.")
            else:
                marker.write_text(encode({"time": state["time"]}), encoding="utf-8")
    if options.get("auto_ingest") is True:
        state = ingest_run(root, out, job, report)
        report["library_import"] = state["changes"]
        for problem in state["errors"]:
            issues(report, "case_library", problem["reason"])
    learning = job.setdefault("learning", {})
    if options.get("event_only"):
        learning["same_event_only"] = True
    for field in ("countries", "years"):
        if options.get(field):
            learning[field] = strings(options[field])
    attach_library(root, job, spec, options, out, report)
    return match_notes(read_json(out / "case-matches.json"), report["language"])


def match_notes(result, lang):
    zh = lang == "zh"
    lines = ["", "## 项目匹配记录" if zh else "## Local matches", ""]
    for key, label in (("fulltext", "可比较的全文" if zh else "Comparable full texts"),
                       ("supplements", "答辩与节选，单独分析" if zh else "Presentation and excerpt studies"),
                       ("leads", "其他线索，不参与写作分析" if zh else "Other leads, excluded from analysis")):
        lines.extend([f"### {label}", ""])
        if not result[key]:
            lines.append("无符合条件的记录。" if zh else "No matches.")
        for r in result[key][:5]:
            scope = ("同赛事" if r["same_event"] else "跨赛事") if zh else ("Same event" if r["same_event"] else "Other event")
            title = " · ".join(str(s) for s in (scope, r["event"], r["year"], r.get("school"), r["title"],
                                                r.get("award"), r.get("locator"), " / ".join(r["matched"][:5])) if s)
            lines.append("- " + re.sub(r"([\\`*_{}\[\]<>])", r"\\\1", " ".join(title.split())))
            if key == "supplements" and r.get("notes"):
                label = "查看结构笔记" if zh else "Reading guide"
                lines.append(f'  [{label}]({r["notes"]})')
            if r.get("summary"):
                notes = re.sub(r"([\\`*_{}\[\]<>])", r"\\\1", " ".join(r["summary"].split()))
                lines.append("  " + notes)
        lines.append("")
    lines.append("详见 `case-matches.json`。" if zh else "See `case-matches.json` for provenance and matching terms.")
    return "\n".join(lines) + "\n"


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("action", choices=["sync", "match", "ingest", "index"])
    p.add_argument("--library", type=Path, required=True)
    p.add_argument("--source", type=Path, help="A trusted source config instead of the built-in pack")
    p.add_argument("--pack", choices=["china", "global", "all"], default="all")
    p.add_argument("--language", choices=["zh", "en"], default="zh")
    p.add_argument("--offline", action="store_true")
    p.add_argument("--refresh", action="store_true", help="Recheck the remote bytes of cached sources")
    p.add_argument("--job", type=Path)
    p.add_argument("--run", type=Path)
    p.add_argument("--out", type=Path)
    args = p.parse_args()
    root = args.library.resolve()
    try:
        if args.action == "sync":
            source = args.source or PACK
            result = sync(root, read_json(source) if args.source else package(args.pack),
                          source.resolve().parent, offline=args.offline, refresh=args.refresh, language=args.language)
        elif args.action == "index":
            result = render_catalog(root, args.language)
        else:
            if not args.job:
                p.error("--job is required")
            job = read_json(args.job)
            if args.action == "ingest":
                if not args.run:
                    p.error("--run is required")
                result = ingest_run(root, args.run, job)
            else:
                from prepare_submission import project_spec
                result = match_library(root, job, project_spec(job, args.job.resolve().parent),
                                       job.get("case_library", {}))
                if args.out:
                    args.out.parent.mkdir(parents=True, exist_ok=True)
                    with args.out.open("x", encoding="utf-8") as f:
                        json.dump(result, f, ensure_ascii=False, indent=2)
                    result = {"out": str(args.out), "hits": result["hits"],
                              "fulltext": len(result["fulltext"]), "supplements": len(result["supplements"]),
                              "leads": len(result["leads"])}
        print(json.dumps(result, ensure_ascii=False, indent=2))
        return 2 if result.get("errors") else 0
    except (ValueError, OSError, KeyError, sqlite3.Error) as exc:
        p.error(str(exc))


if __name__ == "__main__":
    raise SystemExit(main())
