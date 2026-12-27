"""Download public competition materials and optionally produce an illustrated Word draft."""
from __future__ import annotations

import argparse
from collections import Counter
from copy import deepcopy
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
import subprocess

from acquire_materials import acquire, add_file, issues, read_json, safe_page
from audit_docx_layout import audit_docx, audit_pdf
from auto_illustrate import illustrate, strings
from build_docx import build_document
from material_index import write_index
from pdf_utils import render_pdf_to_pngs
from render_pdf_preview import export_with_libreoffice, export_with_word_com
from visual_library import sheets


def save(path, value):
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def project_spec(job, base):
    source = job.get("project", {})
    if isinstance(source, str):
        path = (base / source).resolve()
        base = path.parent
        if path.suffix.lower() == ".json":
            source = read_json(path)
        elif path.suffix.lower() in {".txt", ".md"}:
            blocks = []
            for line in path.read_text(encoding="utf-8-sig").splitlines():
                line = line.strip()
                if line:
                    heading = re.fullmatch(r"(#{1,3})\s+(.+)", line)
                    blocks.append({"type": "heading" + str(len(heading[1])), "text": heading[2]}
                                  if heading else {"type": "paragraph", "text": line})
            source = {"blocks": blocks}
        else:
            raise ValueError("Use a build-spec JSON or UTF-8 Markdown/text for a free-layout draft")
    spec = deepcopy(source)
    if not isinstance(spec, dict) or not isinstance(spec.get("blocks", []), list):
        raise ValueError("project must contain an array of blocks")
    for block in spec.get("blocks", []):
        if block.get("type") in ("figure", "figure_pair"):
            for image in block.get("items", [block]):
                image["path"] = str((base / image["path"]).resolve())
                image["sha256"] = hashlib.sha256(Path(image["path"]).read_bytes()).hexdigest()
    return spec


def reuse(manifest, out, report):
    """Rebuild from a previous trusted run without any network access."""
    root = manifest.resolve().parent
    previous = read_json(manifest)
    report["skipped"] = Counter()
    report["original_run_utc"] = previous.get("original_run_utc") or previous.get("created_utc")
    report["searches"] = previous.get("searches", [])
    report["skipped"].update(previous.get("skipped", {}))
    report["prior_issues"] = previous.get("prior_issues", []) + previous.get("issues", [])
    for row in previous["files"]:
        role = row["role"]
        path = (root / row["path"]).resolve()
        if role not in {"winner", "template", "image"} or not path.is_relative_to(root / "files" / role):
            raise ValueError("Invalid material path in manifest")
        if path.stat().st_size > 25_000_000:
            raise ValueError("Oversized cached file")
        data = path.read_bytes()
        if hashlib.sha256(data).hexdigest() != row["sha256"]:
            raise ValueError("Cached original changed. Recheck its source.")
        add_file(data, out, report, role, row)
    photos = [r for r in report["files"] if r["role"] == "image"]
    report["outputs"].extend(sheets(out, photos, "contact"))


def review(files, notes):
    """Apply visual observations by stable ID. Notes cannot elevate rights or evidence status."""
    photos = {r["id"]: r for r in files if r["role"] == "image"}
    for uid, note in notes.items():
        if uid not in photos:
            raise ValueError(f"Unknown image ID {uid}")
        row = photos[uid]
        if set(note) - {"caption", "tags", "exclude", "usage", "credit_name"}:
            raise ValueError("Review supports only caption, tags, credit_name, usage and exclude")
        if note.get("exclude"):
            row["eligible"] = False
        if "caption" in note:
            row["caption"] = note["caption"].strip()
        if "tags" in note:
            row["tags"] = strings(note["tags"])
        if "usage" in note:
            if note["usage"] not in {"background", "diagram"}:
                raise ValueError("Review cannot elevate an illustration to project evidence")
            row["usage"] = note["usage"]
        if note.get("credit_name") and row.get("author") and row.get("page") and row.get("license"):
            row["source"] = " · ".join(filter(None, [note["credit_name"].strip(), row["license"],
                                                     row["page"], row.get("license_url")]))
        row["visual_note"] = True


def compose(spec, layout, out, report):
    photos = {r["id"]: r for r in report["files"] if r["role"] == "image"}
    local = [dict(r, path=str(out / r["path"])) for r in photos.values()]
    result, placements = illustrate(spec, local, layout)
    report["placements"] = placements
    report["figure_count"] = sum(2 if b["type"] == "figure_pair" else 1 for b in result["blocks"]
                                 if b.get("type") in {"figure", "figure_pair", "diagram"})
    ids = {p["id"] for p in placements}
    for block in result["blocks"]:
        uid = block.get("id")
        if block.get("type") != "figure" or uid not in ids:
            continue
        row = photos[uid]
        block["path"] = row["path"]
        # Keep full provenance as clickable links without breaking the caption across lines.
        page = safe_page(row.get("page"))
        if page:
            source = block["source"].replace(page, "")
            if row.get("license_url"):
                source = source.replace(row["license_url"], "")
            source = source.strip(" ·")
            block["source"] = source or row["title"]
            block["source_url"] = page
            block["license_url"] = safe_page(row.get("license_url"))
            block["link_language"] = report["language"]
    save(out / "illustrated.json", result)
    build_document(result, out / "draft.docx", out)
    report["outputs"].extend(["draft.docx", "illustrated.json"])
    report["docx_audit"] = audit_docx(out / "draft.docx", 20)


def preview(out, report):
    doc, pdf = out / "draft.docx", out / "draft.pdf"
    try:
        if not export_with_libreoffice(doc, pdf):
            success, _ = export_with_word_com(doc, pdf)
            if not success:
                raise ValueError("PDF unavailable. Use LibreOffice or Windows Word for the page review.")
        report["outputs"].append(pdf.name)
        report["pdf_audit"] = audit_pdf(pdf, 20)
        pages = render_pdf_to_pngs(pdf, out / "pages", dpi=115)
        report["pages"] = [Path(p).relative_to(out).as_posix() for p in pages]
    except (OSError, ValueError, RuntimeError, subprocess.SubprocessError) as exc:
        issues(report, "render", exc)


def run(job_path, out, offline=False, reuse_path=None, render=True, materials_only=False):
    job = read_json(job_path)
    base, out = job_path.resolve().parent, out.resolve()
    spec = project_spec(job, base)
    layout = job.get("layout", {})
    if out.exists() and (not out.is_dir() or any(out.iterdir())):
        raise ValueError("Use a new or empty folder to keep previous originals and drafts intact")
    out.mkdir(parents=True, exist_ok=True)
    lang = layout.get("language") or spec.get("language")
    if not lang:
        lang = "zh" if any(re.search(r"[\u3400-\u9fff]", b.get("text", "")) for b in spec.get("blocks", [])) else "en"
    report = {"created_utc": datetime.now(timezone.utc).isoformat(), "event": job.get("event", ""),
              "language": "zh" if lang.startswith("zh") else "en", "searches": [], "files": [],
              "outputs": ["manifest.json"], "issues": [], "placements": []}
    try:
        if reuse_path:
            reuse(reuse_path, out, report)
        else:
            acquire(job, base, out, report, spec, offline)
        from case_library import use_library
        notes = use_library(job, base, spec, out, report, bool(offline or reuse_path))
        review(report["files"], job.get("review", {}))
        counts = Counter(row["role"] for row in report["files"])
        learn = job.get("learning") is not False and bool(
            counts["winner"] or "learning" in job or spec.get("blocks"))
        if learn:
            from entry_strategy import adapt, check_limits, study_report
            spec, layout, plan = adapt(job, spec, report["files"], out, report["language"])
            save(out / "strategy.json", plan)
            (out / "strategy.md").write_text(study_report(plan, report["language"]) + notes, encoding="utf-8")
            report["outputs"].extend(["strategy.md", "strategy.json"])
            report["strategy"] = {k: plan[k] for k in ("family", "selected", "basis", "order_action", "locked")}
            if (job.get("learning") or {}).get("require_verified") and not plan["selected"]:
                issues(report, "study", "No matching verified full entry. See strategy.json for exclusions.")
                report["incomplete"] = True
        for role in strings(job.get("required", [])):
            if role not in {"template", "winner", "image"}:
                raise ValueError("Unknown required role")
            if not counts[role]:
                issues(report, role, "Requested material not retrieved")
                report["incomplete"] = True
        if not materials_only and job.get("template_fill"):
            from template_copy import fill_template
            target = fill_template(out, report["files"], job["template_fill"], base)
            report["outputs"].append(target.name)
            report["placements"] = [{"id": fig["id"], "section": fig["placeholder"]}
                                    for fig in job["template_fill"].get("figures", [])]
            report["docx_audit"] = audit_docx(target, 20)
        elif not materials_only and learn and plan["locked"] and spec.get("blocks"):
            issues(report, "rules", "Layout locked. Map the official template before typesetting.")
            report["incomplete"] = True
        elif not materials_only and spec.get("blocks"):
            compose(spec, layout, out, report)
            if render:
                preview(out, report)
                if not report.get("pages"):
                    report["incomplete"] = True
        if not materials_only and not report["placements"] and job.get("require_placement"):
            issues(report, "layout", "No eligible image matched an allowed paragraph")
            report["incomplete"] = True
        if learn and not materials_only:
            for problem in check_limits(job, spec, report):
                issues(report, "rules", problem)
                report["incomplete"] = True
        for check in ("docx_audit", "pdf_audit"):
            for message in report.get(check, {}).get("errors", []):
                issues(report, check, message)
                report["incomplete"] = True
        if (not report["files"] and not any(s.endswith(".docx") for s in report["outputs"])
                and not any(report.get("case_matches", {}).values())):
            issues(report, "files", "No materials or drafts produced")
            report["incomplete"] = True
    except Exception as exc:
        issues(report, "production", exc)
        report["incomplete"] = True
        raise
    finally:
        save(out / "manifest.json", report)
        write_index(out, report)
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("job", type=Path)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--offline", action="store_true", help="Read only explicit local inputs")
    parser.add_argument("--reuse", type=Path, help="Use a previous local manifest instead of searching or downloading")
    parser.add_argument("--no-pdf", action="store_true", help="Skip PDF/page preview for the free-layout draft")
    parser.add_argument("--materials-only", action="store_true", help="Collect and inspect files without typesetting")
    args = parser.parse_args()
    try:
        result = run(args.job, args.out, args.offline, args.reuse, not args.no_pdf, args.materials_only)
    except (ValueError, OSError, RuntimeError, TypeError, KeyError) as exc:
        parser.error(str(exc))
    print(json.dumps({"index": str(args.out / "index.html"),
                      "saved": Counter(f["role"] for f in result["files"]),
                      "placed": len(result["placements"]), "outputs": result["outputs"],
                      "issues": len(result["issues"]), "incomplete": result.get("incomplete", False)},
                     ensure_ascii=False, indent=2))
    return 2 if result.get("incomplete") else 0


if __name__ == "__main__":
    raise SystemExit(main())
