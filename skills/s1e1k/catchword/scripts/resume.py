"""Private single-owner checkpoints. No commands or source paths are loaded from state."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import sys

LIMIT = 64 * 1024 * 1024


def require(ok):
    if not ok:
        raise ValueError("Invalid or unsafe checkpoint, scope or file")


def local(name, new=False):
    require(isinstance(name, str) and 0 < len(name) <= 512 and not re.search(r'[:\x00-\x1f]', name))
    parts = name.replace("\\", "/").split("/")
    p = Path(".")
    for i, part in enumerate(parts):
        require(part and part not in (".", "..") and part[-1] not in ". ")
        require(not re.fullmatch(r"(?i)(con|prn|aux|nul|com[0-9]|lpt[0-9])(?:\..*)?", part))
        p = p / part
        if i + 1 == len(parts) and new:
            break
        meta = p.lstat()
        require(not getattr(meta, "st_file_attributes", 0) & 0x400)
        if i + 1 < len(parts):
            require(stat.S_ISDIR(meta.st_mode))
        else:
            require(stat.S_ISREG(meta.st_mode) and meta.st_nlink == 1)
    return p


def snapshot(names):
    require(1 <= len(names) <= 256)
    result = {}
    seen = set()
    remaining = LIMIT
    for name in names:
        p = local(name)
        key = p.as_posix()
        require(key.casefold() not in seen)
        seen.add(key.casefold())
        before = p.stat()
        remaining -= before.st_size
        require(remaining >= 0)
        digest = hashlib.sha256()
        with p.open("rb") as stream:
            for block in iter(lambda: stream.read(131072), b""):
                digest.update(block)
        result[key] = digest.hexdigest()
        after = p.stat()
        require(os.path.samestat(before, after) and before.st_mtime_ns == after.st_mtime_ns
                and before.st_size == after.st_size)
    return result


def unique(pairs):
    require(len(dict(pairs)) == len(pairs))
    return dict(pairs)


def checkpoint(mode, state, names, note=None):
    require(mode in ("save", "read"))
    path = local(state, new=mode == "save")
    now = snapshot(names)
    require(path.as_posix().casefold() not in {k.casefold() for k in now})
    if mode == "read":
        require(note is None and path.stat().st_size <= 256 * 1024)
        saved = json.loads(path.read_bytes(), object_pairs_hook=unique)
        require(type(saved) is dict and set(saved) == {"schema", "files", "note"}
                and saved["schema"] == "catchword/self/1")
        old = saved["files"]
        require(type(old) is dict and 1 <= len(old) <= 256 and all(
            type(v) is str and re.fullmatch("[0-9a-f]{64}", v) for v in old.values()))
        if old.keys() != now.keys():
            return {"status": "scope_changed"}
        changed = sorted(k for k in now if now[k] != old[k])
        if changed:
            return {"status": "stale", "changed": changed}
        note = saved["note"]
    require(type(note) is str and note.strip() and len(note.encode()) <= 2048 and "\x00" not in note)
    if mode == "read":
        return {"status": "match", "prior_note": note}
    data = json.dumps(dict(schema="catchword/self/1", files=now, note=note), ensure_ascii=False).encode()
    require(len(data) <= 256 * 1024)
    with os.fdopen(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_BINARY", 0),
                           0o600), "wb") as f:
        f.write(data)
    return {"status": "saved", "files": len(now)}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("mode", choices=["save", "read"])
    p.add_argument("state")
    p.add_argument("--note")
    p.add_argument("files", nargs="+")
    args = p.parse_intermixed_args()
    try:
        result = checkpoint(args.mode, args.state, args.files, args.note)
    except (ValueError, OSError, RecursionError):
        p.error("Checkpoint unavailable. Recheck the evidence.")
    sys.stdout.buffer.write((json.dumps(result, ensure_ascii=False) + "\n").encode("utf8"))
    return 0 if result["status"] in ("saved", "match") else 1


if __name__ == "__main__":
    sys.exit(main())
