"""Inspect research project organization without changing files or importing project code."""

import argparse
import json
import os
import re
from pathlib import Path

SKIP = {"data", "sources", "scratch", "raw", "node_modules", "build", "dist", "venv", "__pycache__"}
VARIANT = re.compile(r"_(?:v\d+|final|new|old|copy|backup|fixed)$", re.I)


def audit(root: Path) -> list[str]:
    """Return review prompts for code copies and incomplete experiment records."""
    findings = []
    for folder, dirs, files in os.walk(root, onerror=raise_scan_error):
        base = Path(folder)
        dirs[:] = sorted(
            d for d in dirs if d not in SKIP and not d.startswith(".") and not (base / d).is_symlink()
        )
        rel = base.relative_to(root)
        for name in sorted(files):
            path = rel / name
            if name.startswith(".") or (base / name).is_symlink():
                continue
            if path.suffix in {".py", ".ipynb"}:
                if VARIANT.search(path.stem):
                    findings.append(f"{path} — compare with the original before merging variants")
                elif base == root and name not in {"setup.py", "conftest.py"}:
                    findings.append(f"{path} — review whether this belongs in src/ or scripts/")
            if base == root and name.lower() in {"report.md", "results.md", "summary.md"}:
                findings.append(f"{path} — link findings to an experiment record")
        if len(rel.parts) != 2 or rel.parts[0] != "experiments":
            continue
        entry = base / "entry.json"
        if entry.is_symlink() or not entry.is_file():
            if re.match(r"\d{4}-\d\d-\d\d-", base.name):
                findings.append(f"{rel} — check for an unfinished run or missing entry.json")
            continue
        try:
            record = json.loads(entry.read_text(encoding="utf-8"))
        except (ValueError, OSError):
            findings.append(f"{rel}/entry.json — cannot read the JSON record")
            continue
        run = record.get("run") if isinstance(record, dict) else None
        missing = [
            key for key in ("commit", "command", "data", "seed")
            if not isinstance(run, dict) or run.get(key) in (None, "")
        ]
        if missing:
            findings.append(f"{rel}/entry.json — missing run details: {', '.join(missing)}")
    return findings


def raise_scan_error(error: OSError) -> None:
    """Avoid reporting a clean scan when directories are inaccessible."""
    raise error


def main() -> None:
    """Print review prompts, optionally failing CI on any finding."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("project", type=Path, nargs="?", default=Path.cwd())
    parser.add_argument("--check", action="store_true", help="exit 1 when review items exist")
    args = parser.parse_args()
    try:
        findings = audit(args.project.resolve())
    except OSError as error:
        parser.error(str(error))
    for item in findings:
        print(f"- {item}")
    print(f"{len(findings)} items to review. No files changed.")
    if args.check and findings:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
