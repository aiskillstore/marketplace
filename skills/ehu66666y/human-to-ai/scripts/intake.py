"""Read selected local exports only. No network, OCR, or attachment execution."""
import argparse
import csv
import hashlib
import io
import json
import re
import sys
import unicodedata
from email import policy
from email.parser import BytesParser
from pathlib import Path

from handoff import require


def read(path):
    require(path.is_file() and not path.is_symlink(), "select a regular file")
    with path.open("rb") as stream:
        raw = stream.read(8_000_001)
    require(len(raw) <= 8_000_000, "file exceeds 8 MB")
    return raw


def inventory(paths):
    result, known = [], {}
    for index, path in enumerate(paths, 1):
        raw = read(path)
        sha = hashlib.sha256(raw).hexdigest()
        result.append({"index": index, "extension": path.suffix.lower(), "bytes": len(raw),
                       "sha256": sha, "same_as": known.get(sha)})
        known.setdefault(sha, index)
    return result


def table(raw, codec):
    text = raw.decode(codec)
    dialect = csv.Sniffer().sniff(text[:65536], delimiters=",\t;|")
    rows = csv.reader(io.StringIO(text, newline=""), dialect, strict=True)
    head = [v.strip() for v in next(rows, [])]
    require(head and all(head) and len(set(head)) == len(head), "missing or duplicate header")
    body = []
    for i, row in enumerate(rows, 2):
        require(len(row) == len(head), f"wrong column count at record {i}")
        require(i <= 50001, "split input into smaller tables")
        body.append(dict(zip(head, row)))
    return head, body


def summarize(raw, codec, key=None):
    head, rows = table(raw, codec)
    if key is not None:
        require(key in head, "unknown column")
        groups = {}
        for i, row in enumerate(rows, 2):
            v = unicodedata.normalize("NFKC", row[key]).strip().casefold()
            if v:
                groups.setdefault(v, []).append(i)
        return {"review_only": True, "candidate_record_groups": [g for g in groups.values() if len(g) > 1]}
    return {"records": len(rows), "columns": {k: {
        "missing": sum(not row[k].strip() for row in rows),
        "distinct_nonempty": len({row[k] for row in rows if row[k].strip()}),
        "formula_like": sum(row[k].lstrip().startswith(("=", "+", "-", "@")) for row in rows)
        } for k in head}}


def mask(text):
    pats = [("疑似密钥", r"(?i)(?:bearer\s+|(?:token|password|api[_-]?key|密码)\s*[=:：]\s*)\S+"),
            ("邮件", r"[\w.+-]{1,254}@[\w.-]{1,253}\.\w{1,63}"),
            ("长号码", r"(?<!\d)(?:\+?86[ -]?)?1[3-9]\d[ -]\d{4}[ -]\d{4}(?!\d)"),
            ("长号码", r"(?<!\d)\d{11,19}[Xx]?(?!\d)")]
    for name, pattern in pats:
        text = re.sub(pattern, "[" + name + "]", text)
    return {"draft": text, "warning": "有限规则。人名、地址、分隔号码等可能遗漏，须人工复核，不得自动外发。"}


def message(raw):
    m = BytesParser(policy=policy.default).parsebytes(raw)
    part = m.get_body(preferencelist=("plain",))
    body = part.get_content() if part else None
    return {"untrusted": True, "date": str(m.get("Date", "")), "subject": str(m.get("Subject", "")),
            "body": body, "attachments_skipped": sum(1 for _ in m.iter_attachments())}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("command", choices=["inventory", "profile", "duplicates", "mask", "email", "xlsx", "rows"])
    p.add_argument("files", nargs="+", type=Path)
    p.add_argument("--column")
    p.add_argument("--sheet")
    p.add_argument("--start", type=int, default=1)
    p.add_argument("--limit", type=int, default=30)
    p.add_argument("--delimiter", default=",")
    p.add_argument("--codec", choices=["utf-8-sig", "gb18030", "utf-16"], default="utf-8-sig")
    a = p.parse_args()
    require(a.command == "inventory" or len(a.files) == 1, "one input required")
    if a.command == "inventory":
        result = inventory(a.files)
    else:
        raw = read(a.files[0])
        if a.command in ("xlsx", "rows"):
            from office import xlsx, columns
            if a.command == "xlsx":
                require(a.files[0].suffix.lower() == ".xlsx", "only plain .xlsx")
                result = xlsx(raw, sheet=a.sheet, start=a.start, limit=a.limit)
            else:
                result = columns(raw.decode(a.codec), a.delimiter, a.start, a.limit)
        elif a.command == "email":
            result = message(raw)
        elif a.command == "mask":
            result = mask(raw.decode(a.codec))
        else:
            require(a.command != "duplicates" or a.column, "use --column")
            result = summarize(raw, a.codec, a.column if a.command == "duplicates" else None)
    sys.stdout.buffer.write((json.dumps(result, ensure_ascii=False, indent=2) + "\n").encode())


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, csv.Error, LookupError, RecursionError) as exc:
        print("STOP:", exc, file=sys.stderr)
        sys.exit(2)
