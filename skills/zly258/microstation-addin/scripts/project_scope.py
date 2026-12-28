"""Read-only project-boundary checks shared by the static validators.

They reject linked/reparse paths instead of scanning another project and never
execute a project, load a DLL, read network shares, or establish a runtime sandbox.
"""
from __future__ import annotations

import fnmatch
import os
import stat
import sys
from pathlib import Path

MAX_SOURCE_BYTES = 16 * 1024 * 1024
EXCLUDED_DIRS = {".git", ".vs", "bin", "obj", "packages", "node_modules"}

class ScopeError(ValueError):
    """The requested static scan cannot be completed within its project boundary."""

def _linked(path: Path) -> bool:
    info = path.lstat()
    return stat.S_ISLNK(info.st_mode) or bool(
        getattr(info, "st_file_attributes", 0) & getattr(stat, "FILE_ATTRIBUTE_REPARSE_POINT", 0x400)
    )

def project_root(argument: str, allow_project_file: bool = False) -> Path:
    raw = Path(argument).expanduser().absolute()
    if str(raw).startswith(("\\\\", "//")):
        raise ScopeError("network-share paths are not supported by the local validator")
    # Check root and ancestors before resolving; a user may choose a different
    # real project directory explicitly rather than relying on a reparse path.
    for p in (raw, *raw.parents):
        if p.exists() or p.is_symlink():
            if _linked(p):
                raise ScopeError(f"linked/reparse scan scope is not supported: {p}")
    if not raw.exists():
        raise ScopeError(f"path does not exist: {raw}")
    root = raw.resolve(strict=True)
    if root in (Path(root.anchor), Path.home().resolve()):
        raise ScopeError("choose a specific project directory, not a drive/home root")
    if root.is_file() and allow_project_file and root.suffix.lower() == ".csproj":
        check_source(root)
        return root
    if not root.is_dir():
        raise ScopeError(f"choose a project directory{' or .csproj file' if allow_project_file else ''}: {root}")
    return root

def check_source(path: Path) -> None:
    # Called again at each read, including explicitly discovered companions.
    # Static validation is intended for a quiescent project, not adversarial
    # concurrent filesystem mutations.
    for parent in (path, *path.parents):
        if _linked(parent):
            raise ScopeError(f"refusing linked/reparse path: {path}")
    info = path.lstat()
    if not stat.S_ISREG(info.st_mode):
        raise ScopeError(f"not a regular source file: {path}")
    if info.st_size > MAX_SOURCE_BYTES:
        raise ScopeError(f"source exceeds 16 MiB scan limit: {path}")

def iter_sources(root: Path, pattern: str):
    if not root.is_dir():
        raise ScopeError(f"scan root is not a directory: {root}")
    def on_error(exc):
        raise ScopeError(f"project traversal failed: {exc.filename or root}")
    for directory, dirs, files in os.walk(root, topdown=True, followlinks=False, onerror=on_error):
        folder = Path(directory)
        dirs[:] = sorted(d for d in dirs if d not in EXCLUDED_DIRS)
        for d in dirs:
            if _linked(folder / d):
                raise ScopeError(f"linked/reparse directory requires explicit local scope: {folder / d}")
        for name in sorted(files):
            if not fnmatch.fnmatch(name.lower(), pattern.lower()):
                continue
            path = folder / name
            check_source(path)
            yield path

def run_cli(main) -> int:
    try:
        return main()
    except (ScopeError, OSError) as exc:
        print(f"Project scan incomplete: {exc}", file=sys.stderr)
        return 2
