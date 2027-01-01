#!/usr/bin/env python3
"""Read-only snapshot of a directory or ZIP against explicit delivery requirements."""
import argparse
import codecs
import hashlib
import json
import os
import re
import stat
import sys
import unicodedata
import zipfile
try:
    import zlib
except ImportError:
    zlib = None
try:
    import lzma
except ImportError:
    lzma = None
from pathlib import Path

INTEGRITY_ERRORS = (zipfile.BadZipFile,) + ((zlib.error,) if zlib else ()) + ((lzma.LZMAError,) if lzma else ())
MIB = 1024 * 1024
FORMATS = {"any", "utf8", "json", "pdf-header", "png-header", "jpeg-header",
           "wav-header", "mp4-header", "zip-header"}
# Common Windows device names, including the three recognized superscript digits.
RESERVED = {"CON", "PRN", "AUX", "NUL", "CONIN$", "CONOUT$",
            *(f"{prefix}{digit}" for prefix in ("COM", "LPT") for digit in "123456789¹²³")}


class InputError(Exception):
    pass


def safe_path(path):
    if not path or "\\" in path or path.startswith("/") or len(path) > 1024:
        return False
    parts = path.split("/")
    return all(p not in ("", ".", "..") and not p.endswith((" ", "."))
               and not any(ord(c) < 32 or ord(c) == 127 or c in '<>:"|?*' for c in p)
               and p.split(".", 1)[0].rstrip(" .").upper() not in RESERVED
               for p in parts)


def normalized(path):
    return unicodedata.normalize("NFC", path).casefold()


def alias_or_reparse(st):
    return stat.S_ISLNK(st.st_mode) or bool(getattr(st, "st_file_attributes", 0)
                                           & getattr(stat, "FILE_ATTRIBUTE_REPARSE_POINT", 0))


def stable(a, b):
    return (a.st_dev, a.st_ino, a.st_size, a.st_mtime_ns, a.st_mode) == (
        b.st_dev, b.st_ino, b.st_size, b.st_mtime_ns, b.st_mode)


def load_manifest(path):
    if path is None:
        return None
    try:
        if path.stat().st_size > MIB:
            raise InputError("manifest exceeds 1 MiB")
        def unique_pairs(pairs):
            result = {}
            for key, value in pairs:
                if key in result:
                    raise ValueError("duplicate key")
                result[key] = value
            return result
        d = json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=unique_pairs)
    except (OSError, UnicodeError, ValueError, RecursionError):
        raise InputError("manifest cannot be read as JSON")
    if not isinstance(d, dict) or type(d.get("schema_version")) is not int or d["schema_version"] != 1:
        raise InputError("manifest requires schema_version 1")
    if set(d) - {"schema_version", "required", "allow_extra_files", "forbid_duplicate_content"}:
        raise InputError("manifest contains unsupported fields")
    for k in ("allow_extra_files", "forbid_duplicate_content"):
        if k in d and type(d[k]) is not bool:
            raise InputError("manifest flags must be booleans")
    required = d.get("required")
    if not isinstance(required, list) or not required or len(required) > 2000:
        raise InputError("manifest requires 1–2000 required entries")
    seen = set()
    for item in required:
        if not isinstance(item, dict) or set(item) - {"path", "bytes", "min_bytes", "sha256", "format"}:
            raise InputError("invalid manifest entry or unsupported field")
        p = item.get("path")
        if not isinstance(p, str) or not safe_path(p) or normalized(p) in seen:
            raise InputError("manifest required paths must be safe and unique")
        seen.add(normalized(p))
        for k in ("bytes", "min_bytes"):
            if k in item and (type(item[k]) is not int or item[k] < 0):
                raise InputError("manifest byte requirements must be non-negative integers")
        if "bytes" in item and item["bytes"] < item.get("min_bytes", 0):
            raise InputError("contradictory manifest byte requirements")
        if "sha256" in item and (not isinstance(item["sha256"], str)
                                or not re.fullmatch(r"[0-9a-fA-F]{64}", item["sha256"])):
            raise InputError("invalid expected SHA-256")
        if not isinstance(item.get("format", "any"), str) or item.get("format", "any") not in FORMATS:
            raise InputError("unsupported requested format check")
    return d


def check_header(kind, data):
    if kind == "png-header":
        return data.startswith(b"\x89PNG\r\n\x1a\n")
    if kind == "jpeg-header":
        return data.startswith(b"\xff\xd8\xff")
    if kind == "pdf-header":
        return data.startswith(b"%PDF-")
    if kind == "wav-header":
        return len(data) >= 12 and data[:4] in (b"RIFF", b"RF64") and data[8:12] == b"WAVE"
    if kind == "mp4-header":
        return len(data) >= 12 and data[4:8] == b"ftyp"
    if kind == "zip-header":
        return data.startswith((b"PK\x03\x04", b"PK\x05\x06"))
    return None


class Audit:
    def __init__(self, args, manifest):
        self.args = args
        self.manifest = manifest
        self.expected = {x["path"]: x for x in manifest["required"]} if manifest else {}
        self.files = {}
        self.names = {}
        self.issues = []
        self.fail = False
        self.incomplete = False
        self.entries = 0
        self.bytes_read = 0
        self.kind = None

    def issue(self, severity, code, path=None, **details):
        self.issues.append(dict(severity=severity, code=code,
                                **({"path": path} if path is not None else {}), **details))
        if severity == "FAIL":
            self.fail = True
        if severity == "REVIEW":
            self.incomplete = True

    def entry(self, path, is_dir=False):
        self.entries += 1
        if self.entries > self.args.max_entries:
            self.issue("REVIEW", "entry_limit")
            return False
        if not safe_path(path):
            # Avoid echoing unsafe or hostile paths or terminal controls.
            self.issue("FAIL", "unsafe_relative_name")
            return False
        folded = normalized(path)
        prior = self.names.get(folded)
        if prior is not None:
            self.issue("FAIL", "case_or_unicode_name_collision", path)
            return False
        self.names[folded] = (path, is_dir)
        return True

    def digest(self, path, f, declared):
        item = self.expected.get(path, {})
        kind = item.get("format", "any")
        if declared > self.args.max_file_mib * MIB:
            self.issue("REVIEW", "file_size_limit", path, declared_bytes=declared)
            return None
        if declared > self.args.max_total_mib * MIB - self.bytes_read:
            self.issue("REVIEW", "total_size_limit", path, declared_bytes=declared)
            return None
        decoder = codecs.getincrementaldecoder("utf-8")("strict") if kind == "utf8" else None
        invalid_text = False
        json_copy = bytearray() if kind == "json" and declared <= MIB else None
        h = hashlib.sha256()
        head = bytearray()
        count = 0
        while True:
            # Per-byte bounds protect against incorrect declared sizes and archive bombs.
            remaining = min(self.args.max_file_mib * MIB - count,
                            self.args.max_total_mib * MIB - self.bytes_read)
            chunk = f.read(min(65536, remaining + 1))
            if not chunk:
                break
            count += len(chunk)
            self.bytes_read += len(chunk)
            if len(chunk) > remaining:
                self.issue("REVIEW", "stream_limit", path)
                return None
            h.update(chunk)
            if len(head) < 64:
                head.extend(chunk[:64 - len(head)])
            if decoder and not invalid_text:
                try:
                    decoder.decode(chunk, final=False)
                except UnicodeError:
                    invalid_text = True
            if json_copy is not None:
                json_copy.extend(chunk)
                if len(json_copy) > MIB:
                    json_copy = None
        if count != declared:
            self.issue("FAIL", "declared_size_mismatch", path, actual_bytes=count, declared_bytes=declared)
            return None
        fmt = None
        if kind == "utf8":
            if not invalid_text:
                try:
                    decoder.decode(b"", final=True)
                except UnicodeError:
                    invalid_text = True
            fmt = not invalid_text
        elif kind == "json":
            if json_copy is None:
                self.issue("REVIEW", "json_parse_limit", path)
            else:
                try:
                    def reject_constant(_):
                        raise ValueError()
                    json.loads(json_copy.decode("utf-8"), parse_constant=reject_constant)
                    fmt = True
                except (UnicodeError, ValueError, RecursionError):
                    fmt = False
        elif kind != "any":
            fmt = check_header(kind, bytes(head))
        row = {"path": path, "bytes": count, "sha256": h.hexdigest(),
               "format_check": {"requested": kind, "status": "PASS" if fmt is True else
                                "FAIL" if fmt is False else "NOT_REQUESTED" if kind == "any" else "REVIEW"}}
        if fmt is False:
            self.issue("FAIL", "requested_format_mismatch", path, expected=kind)
        if count == 0:
            self.issue("INFO", "empty_file", path)
        return row

    def ordinary_file(self, current, rel, before):
        if alias_or_reparse(before) or not stat.S_ISREG(before.st_mode):
            self.issue("FAIL", "nonregular_or_link", rel)
            return
        try:
            flags = os.O_RDONLY | getattr(os, "O_BINARY", 0) | getattr(os, "O_NOFOLLOW", 0)
            with os.fdopen(os.open(current, flags), "rb") as f:
                if not stable(before, os.fstat(f.fileno())):
                    self.issue("REVIEW", "file_changed_before_read", rel)
                    return
                row = self.digest(rel, f, before.st_size)
                if not stable(before, os.fstat(f.fileno())) or not stable(before, current.lstat()):
                    self.issue("REVIEW", "file_changed_during_read", rel)
                    row = None
            self.files[rel] = row
        except (OSError, ValueError):
            self.issue("REVIEW", "file_read_error", rel)
            self.files[rel] = None

    def directory(self, root):
        self.kind = "directory"
        # Iterative scanning avoids following symlinks and limits enumerated entries.
        stack = [(root, "", root.lstat())]
        while stack:
            folder, prefix, seen_stat = stack.pop()
            try:
                now = folder.lstat()
                if alias_or_reparse(now) or not stable(seen_stat, now):
                    self.issue("REVIEW", "directory_changed_before_scan", prefix or None)
                    continue
                with os.scandir(folder) as children:
                    for child in children:
                        if self.entries >= self.args.max_entries:
                            self.issue("REVIEW", "entry_limit")
                            return
                        rel = f"{prefix}/{child.name}" if prefix else child.name
                        try:
                            st = child.stat(follow_symlinks=False)
                        except OSError:
                            self.issue("REVIEW", "entry_stat_error")
                            self.entries += 1
                            continue
                        if not self.entry(rel, stat.S_ISDIR(st.st_mode)):
                            continue
                        if alias_or_reparse(st):
                            self.issue("FAIL", "nonregular_or_link", rel)
                        elif stat.S_ISDIR(st.st_mode):
                            stack.append((Path(child.path), rel, st))
                        else:
                            self.ordinary_file(Path(child.path), rel, st)
            except OSError:
                self.issue("REVIEW", "directory_read_error", prefix or None)

    def archive(self, root, before):
        self.kind = "zip"
        if before.st_size > self.args.max_container_mib * MIB:
            self.issue("REVIEW", "zip_container_limit")
            return
        try:
            flags = os.O_RDONLY | getattr(os, "O_BINARY", 0) | getattr(os, "O_NOFOLLOW", 0)
            with os.fdopen(os.open(root, flags), "rb") as src:
                if not stable(before, os.fstat(src.fileno())):
                    self.issue("REVIEW", "archive_changed_before_read")
                    return
                with zipfile.ZipFile(src) as archive:
                    if len(archive.infolist()) > self.args.max_entries:
                        self.issue("REVIEW", "entry_limit")
                        return
                    for info in archive.infolist():
                        p = info.orig_filename
                        is_dir = info.is_dir()
                        if is_dir:
                            p = p[:-1]
                        if not self.entry(p, is_dir):
                            continue
                        mode = info.external_attr >> 16
                        file_type = stat.S_IFMT(mode)
                        # ZIP may represent links/reparse points through Unix mode or Windows attributes.
                        if (file_type not in (0, stat.S_IFDIR if is_dir else stat.S_IFREG)
                                or info.external_attr & 0x400):
                            self.issue("FAIL", "nonregular_or_link", p)
                            continue
                        if is_dir:
                            if info.file_size != 0:
                                self.issue("FAIL", "zip_directory_has_data", p)
                            continue
                        if info.flag_bits & 1:
                            self.issue("REVIEW", "zip_encrypted", p)
                            self.files[p] = None
                            continue
                        if info.file_size and (info.compress_size == 0 or
                                info.file_size / info.compress_size > self.args.max_ratio):
                            self.issue("REVIEW", "zip_ratio_limit", p)
                            self.files[p] = None
                            continue
                        try:
                            with archive.open(info) as member:
                                self.files[p] = self.digest(p, member, info.file_size)
                            # Fully consumed members have had CRC checked by zipfile.
                        except INTEGRITY_ERRORS:
                            self.issue("FAIL", "zip_member_integrity_error", p)
                            self.files[p] = None
                        except OSError as exc:
                            # bz2 identifies corrupt compressed streams with OSError; unrelated IO errors
                            # are not evidence of corruption and remain REVIEW.
                            bad_bzip2 = (info.compress_type == zipfile.ZIP_BZIP2
                                         and str(exc) == "Invalid data stream")
                            self.issue("FAIL" if bad_bzip2 else "REVIEW",
                                       "zip_member_integrity_error" if bad_bzip2 else "zip_member_read_error", p)
                            self.files[p] = None
                        except (RuntimeError, NotImplementedError, ValueError, EOFError):
                            self.issue("REVIEW", "zip_member_read_error", p)
                            self.files[p] = None
                if not stable(before, os.fstat(src.fileno())) or not stable(before, root.lstat()):
                    self.issue("REVIEW", "archive_changed_during_read")
                    self.files = {}
        except zipfile.BadZipFile:
            self.issue("FAIL", "invalid_zip_structure")
        except (RuntimeError, OSError, ValueError, EOFError):
            self.issue("REVIEW", "zip_container_read_error")

    def run(self, root):
        try:
            st = root.lstat()
        except OSError:
            raise InputError("input does not exist or cannot be inspected")
        if alias_or_reparse(st):
            raise InputError("input root must not be a link or reparse point")
        if stat.S_ISDIR(st.st_mode):
            self.directory(root)
        elif stat.S_ISREG(st.st_mode) and root.suffix.lower() == ".zip":
            self.archive(root, st)
        else:
            raise InputError("input must be a directory or ZIP file")
        # A file may conflict with an implicit directory path (ZIP members).
        directory_spelling = {}
        conflicts = set()
        for name, is_dir in self.names.values():
            parts = name.split("/")
            for i in range(1, len(parts) + (1 if is_dir else 0)):
                prefix = "/".join(parts[:i])
                norm = normalized(prefix)
                a = self.names.get(norm)
                if a is not None and not a[1] and (norm, "file") not in conflicts:
                    self.issue("FAIL", "file_directory_conflict", name)
                    conflicts.add((norm, "file"))
                previous = directory_spelling.setdefault(norm, prefix)
                if previous != prefix and (norm, "spelling") not in conflicts:
                    self.issue("FAIL", "implicit_directory_name_collision", name)
                    conflicts.add((norm, "spelling"))
        files = [f for f in self.files.values() if f is not None]
        by_hash = {}
        for f in files:
            by_hash.setdefault(f["sha256"], []).append(f["path"])
        duplicates = [sorted(p) for p in by_hash.values() if len(p) > 1]
        if duplicates:
            self.issue("FAIL" if self.manifest and self.manifest.get("forbid_duplicate_content", False)
                       else "INFO", "exact_duplicate_content", groups=len(duplicates))
        requirement_checks = []
        if self.manifest:
            for p, expectation in self.expected.items():
                row = {"path": p, "expected": expectation}
                requirement_checks.append(row)
                if p not in self.files:
                    row["status"] = "REVIEW" if self.incomplete else "FAIL"
                    self.issue(row["status"], "required_not_observed", p)
                    continue
                f = self.files[p]
                if f is None:
                    row["status"] = "REVIEW"
                    self.issue("REVIEW", "required_not_fully_read", p)
                    continue
                row["observed"] = f
                row["status"] = f["format_check"]["status"]
                if row["status"] == "NOT_REQUESTED":
                    row["status"] = "PASS"
                if "bytes" in expectation and f["bytes"] != expectation["bytes"]:
                    row["status"] = "FAIL"
                    self.issue("FAIL", "expected_size_mismatch", p, expected=expectation["bytes"],
                               actual=f["bytes"])
                if f["bytes"] < expectation.get("min_bytes", 0):
                    row["status"] = "FAIL"
                    self.issue("FAIL", "below_min_bytes", p, expected=expectation["min_bytes"], actual=f["bytes"])
                if "sha256" in expectation and f["sha256"] != expectation["sha256"].lower():
                    row["status"] = "FAIL"
                    self.issue("FAIL", "expected_sha256_mismatch", p, expected=expectation["sha256"].lower(),
                               actual=f["sha256"])
            if not self.manifest.get("allow_extra_files", False):
                for p in sorted(self.files.keys() - self.expected.keys()):
                    self.issue("FAIL", "unexpected_file", p)
        else:
            self.issue("REVIEW", "no_expected_manifest")
        status = "FAIL" if self.fail else "NEEDS_REVIEW" if self.incomplete else "PASS"
        return {"schema_version": 1, "status": status, "scope": "mechanical checks only",
                "input_kind": self.kind, "expected_manifest": bool(self.manifest),
                "entries_observed": min(self.entries, self.args.max_entries),
                "files_fully_read": len(files), "files_not_fully_read": sum(f is None for f in self.files.values()),
                "bytes_read": self.bytes_read, "files": sorted(files, key=lambda f: f["path"]),
                "duplicates": sorted(duplicates), "requirement_checks": requirement_checks, "issues": self.issues,
                "limitations": ["Header checks are not format decoding.",
                                "No content-quality, copyright, malware, secret-detection, or semantic validation.",
                                "Nested archives are not expanded.",
                                "PASS means only the requested mechanical requirements were verified."]}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("input", type=Path)
    p.add_argument("--manifest", type=Path)
    p.add_argument("--max-entries", type=int, default=2000)
    p.add_argument("--max-file-mib", type=int, default=128)
    p.add_argument("--max-total-mib", type=int, default=512)
    p.add_argument("--max-container-mib", type=int, default=256)
    p.add_argument("--max-ratio", type=int, default=200)
    a = p.parse_args()
    if not all(0 < x <= limit for x, limit in [
        (a.max_entries, 10000), (a.max_file_mib, 1024), (a.max_total_mib, 4096),
        (a.max_container_mib, 1024), (a.max_ratio, 1000)]):
        p.error("limits must be positive and within the documented safety range")
    try:
        out = Audit(a, load_manifest(a.manifest)).run(a.input)
    except InputError as e:
        print(json.dumps({"status": "INPUT_ERROR", "message": str(e)}, ensure_ascii=True))
        return 3
    print(json.dumps(out, ensure_ascii=True, indent=2))
    return {"PASS": 0, "FAIL": 1, "NEEDS_REVIEW": 2}[out["status"]]


if __name__ == "__main__":
    sys.exit(main())
