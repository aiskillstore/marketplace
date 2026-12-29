"""Create private, fresh output trees. Never repair ownership or modes in place."""

import os
from pathlib import Path
import stat
import sys


def private_directory(path, *, create=True, exist_ok=False):
    """Check each parent before using it, without resolving user-provided links."""
    path = Path(path).absolute()
    root = Path(path.anchor)
    if path == root or ".." in path.parts:
        raise ValueError("Use a dedicated output path without '..'.")
    # macOS temporary folders commonly start with these system aliases.
    if sys.platform == "darwin" and path.parts[1] in {"var", "tmp"}:
        alias = root / path.parts[1]
        canonical = Path("/private") / alias.name
        if alias.is_symlink() and alias.resolve(strict=True) == canonical:
            path = canonical / path.relative_to(alias)

    if os.name == "posix":
        uid = os.geteuid()
        trusted = {0, uid, root.stat().st_uid}  # Also allow a remapped system root in containers.
    elif os.name != "nt" or sys.version_info < (3, 13):
        raise PermissionError("Private output requires POSIX or Windows with Python 3.13+.")

    current = root
    for name in path.parts[1:]:
        current = current / name
        try:
            info = current.lstat()
        except FileNotFoundError:
            if not create:
                raise
            current.mkdir(mode=0o700)  # parents=True would create intermediate dirs with defaults.
            info = current.lstat()
        else:
            if current == path and not exist_ok:
                raise FileExistsError("Choose a new output directory.")
        if (
            not stat.S_ISDIR(info.st_mode)
            or getattr(info, "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT
        ):
            raise PermissionError("Use real directories without links in the output path.")
        if os.name == "posix":
            # A trusted sticky directory such as /tmp protects other owners' entries.
            if info.st_uid not in trusted or (info.st_mode & 0o022 and not info.st_mode & stat.S_ISVTX):
                raise PermissionError("Use a trusted parent without shared write access.")
            if current == path and (info.st_uid != uid or info.st_mode & 0o077):
                raise PermissionError("Use a private output directory owned by you (mode 0700).")
    return path
