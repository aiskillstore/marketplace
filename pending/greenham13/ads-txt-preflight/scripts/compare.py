#!/usr/bin/env python3
"""Compare local ads.txt records for inclusion, without validating authorization."""

import os
import re
import stat
import sys
from typing import Dict, List, Tuple


Record = Tuple[str, ...]
DIRECTIVE_NAME = re.compile(r"[A-Za-z][A-Za-z0-9_-]*\Z")
DOMAIN_LABEL = re.compile(r"[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\Z")


class InputError(Exception):
    pass


def parse_record(line: str) -> Record:
    # Treat markup and control characters as ambiguous, never as seller data.
    if "<" in line or ">" in line or any(
        (ord(char) < 32 and char != "\t") or ord(char) == 127 for char in line
    ):
        raise InputError("ambiguous record")

    name, separator, value = line.partition("=")
    if separator and "," not in name:
        name, value = name.strip(" \t"), value.strip(" \t")
        if not DIRECTIVE_NAME.fullmatch(name) or not value:
            raise InputError("malformed directive")
        return ("directive", name, value)

    fields = [field.strip(" \t") for field in line.split(",")]
    if (
        len(fields) not in (3, 4)
        or not all(fields)
        or any(char.isspace() for field in fields for char in field)
    ):
        raise InputError("malformed seller record")
    domain, account, relationship = fields[:3]
    labels = domain.rstrip(".").split(".")
    if (
        len(domain) > 253
        or domain.endswith("..")
        or len(labels) < 2
        or not all(DOMAIN_LABEL.fullmatch(label) for label in labels)
        or relationship.casefold() not in ("direct", "reseller")
    ):
        raise InputError("malformed seller record")
    return ("seller", domain.casefold(), account, relationship.casefold(), *fields[3:])


def read_records(path: str, role: str) -> Dict[Record, List[int]]:
    records = {}  # type: Dict[Record, List[int]]
    descriptor = None
    try:
        # Nonblocking open prevents a named pipe from hanging before fstat.
        descriptor = os.open(path, os.O_RDONLY | getattr(os, "O_NONBLOCK", 0))
        if not stat.S_ISREG(os.fstat(descriptor).st_mode):
            raise InputError("input must be a regular file")
        with os.fdopen(descriptor, "r", encoding="utf-8", closefd=False) as source:
            for number, raw_line in enumerate(source, 1):
                line = raw_line.split("#", 1)[0].rstrip("\r\n").strip(" \t")
                if not line:
                    continue
                try:
                    record = parse_record(line)
                except InputError as error:
                    raise InputError("line {}: {}".format(number, error)) from None
                records.setdefault(record, []).append(number)
    except (OSError, UnicodeError, ValueError):
        raise InputError("{}: cannot read a regular UTF-8 file".format(role)) from None
    except InputError as error:
        raise InputError("{}: {}".format(role, error)) from None
    finally:
        if descriptor is not None:
            os.close(descriptor)
    return records


def main(argv: List[str]) -> int:
    if len(argv) != 3:
        print("Usage: compare.py EXPECTED CANDIDATE", file=sys.stderr)
        return 2
    try:
        expected = read_records(argv[1], "expected")
        if not any(record[0] == "seller" for record in expected):
            raise InputError("expected: baseline must contain at least one seller record")
        candidate = read_records(argv[2], "candidate")
    except InputError as error:
        print(str(error), file=sys.stderr)
        return 2

    missing = [lines for record, lines in expected.items() if record not in candidate]
    if missing:
        print("Missing records: {}".format(len(missing)))
        for lines in missing:
            print("Expected lines: {}".format(", ".join(map(str, lines))))
        return 1
    print("Expected records are present.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
