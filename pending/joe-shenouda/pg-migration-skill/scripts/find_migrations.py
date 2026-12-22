#!/usr/bin/env python3
"""Safely locate generated Prisma and Drizzle SQL migration files."""

from __future__ import annotations

import argparse
import json
import os
from pathlib import Path
from typing import Iterable

MAX_DEPTH = 6
MAX_DIRS_VISITED = 1000
MAX_FILES_FOUND = 500

SKIP_DIRS = {
    ".git",
    ".hg",
    ".svn",
    ".venv",
    "venv",
    "node_modules",
    "__pycache__",
    ".next",
    "dist",
    "build",
    "secrets",
}

TOOL_LOCATIONS: list[tuple[str, tuple[str, ...]]] = [
    ("prisma", ("prisma/migrations",)),
    ("drizzle", ("drizzle", "drizzle/migrations", "src/db/migrations", "db/migrations")),
]


def is_within_root(candidate: Path, root_resolved: Path) -> bool:
    """Return True only if candidate resolves inside root_resolved."""
    try:
        candidate.resolve(strict=False).relative_to(root_resolved)
        return True
    except ValueError:
        return False


def is_secret_like(path: Path) -> bool:
    """Skip common secret or credential files."""
    name = path.name.lower()
    if name.startswith(".env"):
        return True
    if name.endswith((".pem", ".key", ".p12", ".pfx")):
        return True
    return False


def iter_sql_files(base_dir: Path, root_resolved: Path, remaining_dirs: list[int]) -> Iterable[Path]:
    """Walk base_dir safely without following symlinks outside root."""
    if not base_dir.is_dir() or base_dir.is_symlink():
        return
    if not is_within_root(base_dir, root_resolved):
        return

    base_depth = len(base_dir.parts)

    for dirpath, dirnames, filenames in os.walk(base_dir, followlinks=False):
        if remaining_dirs[0] <= 0:
            break
        remaining_dirs[0] -= 1

        current_dir = Path(dirpath)
        if not is_within_root(current_dir, root_resolved):
            dirnames[:] = []
            continue

        depth = len(current_dir.parts) - base_depth
        if depth >= MAX_DEPTH:
            dirnames[:] = []
        else:
            dirnames[:] = sorted(
                d
                for d in dirnames
                if d not in SKIP_DIRS
                and not (current_dir / d).is_symlink()
                and is_within_root(current_dir / d, root_resolved)
            )

        for filename in sorted(filenames):
            if not filename.lower().endswith(".sql"):
                continue
            file_path = current_dir / filename
            if file_path.is_symlink() or is_secret_like(file_path):
                continue
            if not is_within_root(file_path, root_resolved):
                continue
            yield file_path


def find_migrations(root: Path) -> dict[str, object]:
    """Scan conventional Prisma and Drizzle folders under root for SQL migrations."""
    root_resolved = root.resolve()
    remaining_dirs = [MAX_DIRS_VISITED]
    seen_paths: set[str] = set()
    migrations: list[dict[str, str]] = []
    detected_tools: set[str] = set()

    for tool, rel_dirs in TOOL_LOCATIONS:
        for rel_dir in rel_dirs:
            candidate_dir = root_resolved / rel_dir
            if not candidate_dir.exists() or not candidate_dir.is_dir():
                continue
            if candidate_dir.is_symlink() or not is_within_root(candidate_dir, root_resolved):
                continue

            for sql_file in iter_sql_files(candidate_dir, root_resolved, remaining_dirs):
                rel_posix = sql_file.resolve().relative_to(root_resolved).as_posix()
                if rel_posix in seen_paths:
                    continue
                seen_paths.add(rel_posix)
                detected_tools.add(tool)
                migrations.append({"path": rel_posix, "tool": tool})
                if len(migrations) >= MAX_FILES_FOUND:
                    break

            if len(migrations) >= MAX_FILES_FOUND:
                break

    migrations.sort(key=lambda item: (item["path"], item["tool"]))

    return {
        "root": root_resolved.as_posix(),
        "tools": sorted(detected_tools),
        "migrations": migrations,
        "count": len(migrations),
    }


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Auto-detect Prisma and Drizzle SQL migration files."
    )
    parser.add_argument(
        "--root",
        type=Path,
        default=Path("."),
        help="Project root directory to scan (default: current directory).",
    )
    args = parser.parse_args()

    if not args.root.exists() or not args.root.is_dir():
        print(json.dumps({"error": f"Root directory not found: {args.root}"}))
        return 1

    result = find_migrations(args.root)
    print(json.dumps(result, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())