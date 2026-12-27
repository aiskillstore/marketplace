"""Offline preflight of competition files against user-supplied limits. Never submit."""
from __future__ import annotations

import argparse
import csv
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import stat
from zipfile import BadZipFile, ZipFile


FIELDS = {
    "file": set(),
    "csv": {"columns", "rows", "id_column", "reference"},
    "zip": {"members", "only_members"},
    "text": {"max_words", "max_chars"},
    "image": {"width", "height", "min_width", "min_height", "max_width", "max_height"},
}


def name_ok(name):
    return (isinstance(name, str) and not any(ch in name for ch in "\\:\x00")
            and all(part not in ("", ".", "..") for part in name.split("/")))


def local_file(root, name):
    if not name_ok(name):
        raise ValueError("Use relative paths with /, inside the manifest folder")
    path = (root / name).resolve()
    if not path.is_relative_to(root) or not path.is_file():
        raise ValueError("File missing or outside the manifest folder")
    return path


def check_csv(path, id_column, columns=None):
    count, seen, empty, duplicate = 0, set(), 0, 0
    with path.open("r", encoding="utf-8-sig", newline="") as stream:
        reader = csv.reader(stream, strict=True)
        header = next(reader, None)
        if not header or (columns is not None and header != columns):
            raise ValueError("CSV header missing or column names/order differ")
        if id_column is not None:
            if not isinstance(id_column, str) or not id_column or header.count(id_column) != 1:
                raise ValueError("id_column must select exactly one column")
            index = header.index(id_column)
        for row in reader:
            count += 1
            if len(row) != len(header):
                raise ValueError(f"CSV record {count} has the wrong field count")
            if id_column is not None:
                key = row[index]
                if not key.strip():
                    empty += 1
                elif key in seen:
                    duplicate += 1
                else:
                    seen.add(key)
    if empty or duplicate:
        raise ValueError(f"CSV IDs: {empty} blank, {duplicate} repeated")
    return count, seen


def check_zip(path, spec, metrics, errors):
    required = spec.get("members", [])
    if not isinstance(required, list) or not all(map(name_ok, required)) or len(set(required)) != len(required):
        raise ValueError("members must be a list of distinct relative file names")
    if type(spec.get("only_members", False)) is not bool or (spec.get("only_members") and "members" not in spec):
        raise ValueError("only_members requires a boolean and an explicit members list")
    names = set()
    with ZipFile(path) as archive:
        for info in archive.infolist():
            name = info.orig_filename.removesuffix("/")
            if not name_ok(name) or stat.S_ISLNK(info.external_attr >> 16):
                raise ValueError("Unsafe ZIP member path or symbolic link")
            if not info.is_dir():
                if name in names:
                    raise ValueError("Duplicate ZIP file name")
                names.add(name)
    metrics["member_count"] = len(names)
    if not set(required) <= names:
        errors.append(f"Missing {len(set(required) - names)} required ZIP file(s)")
    if spec.get("only_members") and names - set(required):
        errors.append(f"Unexpected ZIP files: {len(names - set(required))}")


def inspect(root, spec, metrics, errors):
    if not isinstance(spec, dict) or not isinstance(spec.get("kind"), str) or spec["kind"] not in FIELDS:
        raise ValueError("kind must be file, csv, zip, text or image")
    kind = spec["kind"]
    extra = set(spec) - FIELDS[kind] - {"path", "kind", "max_bytes"}
    if extra:
        raise ValueError(f"Unknown settings: {sorted(extra)}")
    path = local_file(root, spec.get("path"))
    metrics["bytes"] = path.stat().st_size
    if kind == "csv":
        column = spec.get("id_column")
        if "id_column" in spec and not column:
            raise ValueError("id_column must be a nonempty column name")
        if "columns" in spec and not isinstance(spec["columns"], list):
            raise ValueError("columns must be an array")
        metrics["rows"], ids = check_csv(path, column, spec.get("columns"))
        if "reference" in spec:
            if not column:
                raise ValueError("A reference CSV requires id_column")
            reference = local_file(root, spec["reference"])
            if reference.samefile(path):
                raise ValueError("Reference and entry must be separate files")
            _, expected = check_csv(reference, column)
            if ids != expected:
                errors.append(f"Compared with reference: {len(expected - ids)} missing, {len(ids - expected)} extra IDs")
    elif kind == "zip":
        check_zip(path, spec, metrics, errors)
    elif kind == "text":
        metrics.update(words=0, chars=0)
        with path.open(encoding="utf-8-sig", newline="") as f:
            for line in f:
                metrics["words"] += len(line.split())
                metrics["chars"] += len(line)
    elif kind == "image":
        from PIL import Image
        try:
            with Image.open(path) as im:
                metrics.update(width=im.width, height=im.height, format=im.format)
                if im.getexif().get(274) in (5, 6, 7, 8):
                    metrics["display_axes_swapped"] = True
        except Image.DecompressionBombError as exc:
            raise ValueError("Image too large to inspect safely") from exc
    for key in sorted(set(spec) & {"max_bytes", "rows", "max_words", "max_chars", *FIELDS["image"]}):
        limit = spec[key]
        if type(limit) is not int or limit < 0:
            raise ValueError(f"{key} must be a nonnegative integer")
        actual = metrics[key.split("_")[-1]]
        if key.startswith("max_"):
            failed = actual > limit
        elif key.startswith("min_"):
            failed = actual < limit
        else:
            failed = actual != limit
        if failed:
            errors.append(f"{key}={limit}, actual={actual}")


def unique_keys(pairs):
    obj = dict(pairs)
    if len(obj) != len(pairs):
        raise ValueError("Duplicate settings in manifest")
    return obj


def preflight(manifest, now):
    manifest = manifest.resolve()
    data = json.loads(manifest.read_text(encoding="utf-8-sig"), object_pairs_hook=unique_keys)
    if (not isinstance(data, dict) or set(data) - {"files", "deadline"}
            or not isinstance(data.get("files"), list) or not data["files"]):
        raise ValueError("Expected a nonempty files array and optional deadline")
    report = {"checked_utc": now.isoformat(), "errors": [], "files": [], "manual_review_required": True}
    if "deadline" in data:
        text = data["deadline"]
        if not isinstance(text, str) or not re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?(Z|[+-]\d\d:[0-5]\d)", text):
            raise ValueError("deadline must include a UTC offset, e.g. 2030-03-01T17:00:00+09:00")
        deadline = datetime.fromisoformat(text.replace("Z", "+00:00")).astimezone(timezone.utc)
        report["deadline_utc"] = deadline.isoformat()
        if now >= deadline:
            report["errors"].append("Deadline reached or passed")
    for spec in data["files"]:
        row = {"path": spec.get("path") if isinstance(spec, dict) else None, "metrics": {}, "errors": []}
        try:
            inspect(manifest.parent, spec, row["metrics"], row["errors"])
        except (OSError, ValueError, BadZipFile, csv.Error, ImportError, RuntimeError, SyntaxError) as exc:
            row["errors"].append(str(exc))
        report["files"].append(row)
    report["passed"] = not report["errors"] and not any(r["errors"] for r in report["files"])
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    parser.add_argument("--out", type=Path, help="Optional new JSON file; existing files are not overwritten")
    args = parser.parse_args()
    try:
        report = preflight(args.manifest, datetime.now(timezone.utc))
        content = json.dumps(report, ensure_ascii=False, indent=2)
        if args.out:
            with args.out.open("x", encoding="utf-8") as f:
                f.write(content + "\n")
        print(content)
        return 0 if report["passed"] else 2
    except (OSError, ValueError) as exc:
        parser.exit(2, f"Check failed: {exc}\n")


if __name__ == "__main__":
    raise SystemExit(main())
