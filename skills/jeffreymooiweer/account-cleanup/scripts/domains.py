#!/usr/bin/env python3
"""Run locally on your own computer. Print unique site hosts from a browser login CSV."""
import csv
import ipaddress
from pathlib import Path
import re
import sys
from urllib.parse import urlsplit


def public_host(raw):
    try:
        parsed = urlsplit(raw.strip())
        if parsed.scheme not in ("http", "https") or not parsed.hostname:
            return None
        host = parsed.hostname.rstrip(".").encode("idna").decode("ascii").lower()
        if len(host) > 253 or "." not in host:
            return None
        if any(not re.fullmatch(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?", x) for x in host.split(".")):
            return None
        if host.rsplit(".", 1)[-1] in {"lan", "local", "internal", "localhost", "home", "corp", "arpa"}:
            return None
        if not re.search(r"[a-z]", host.rsplit(".", 1)[-1]):
            return None
        try:
            ipaddress.ip_address(host)
        except ValueError:
            return host
    except (UnicodeError, ValueError):
        return None
    return None


def extract(stream):
    rows = csv.reader(stream, strict=True)
    header = [s.lower().strip() for s in next(rows, [])]
    if header.count("url") != 1:
        raise ValueError("Expected one URL column")
    index = header.index("url")
    domains = set()
    for row in rows:
        if not row:
            continue
        if len(row) != len(header):
            raise ValueError("Malformed row")
        host = public_host(row[index])
        if host:
            domains.add(host)
    return sorted(domains)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: python3 domains.py LOCAL_EXPORT.csv")
    try:
        with Path(sys.argv[1]).open(encoding="utf-8-sig", newline="") as stream:
            hosts = extract(stream)
        for site in hosts:
            print(site)
    except (OSError, UnicodeError, ValueError, csv.Error):
        sys.exit("Unable to read the local export. Check the URL column and CSV format.")
