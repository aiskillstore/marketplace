#!/usr/bin/env python3
"""Compare synthetic or local package metadata with the FairVenue TS2 SDK pins."""

import argparse
import sys
from importlib import metadata

SDK = "fairvenue-schema6-agent 0.4.12"
PINS = {
    "PyNaCl": "1.6.2",
    "pycryptodome": "3.24.0",
    "cffi": "2.1.1",
    "pycparser": "3.0",
}


def local_versions():
    versions = {}
    for name in PINS:
        try:
            versions[name] = metadata.version(name) or "unreadable"
        except metadata.PackageNotFoundError:
            versions[name] = "missing"
        except (KeyError, OSError, UnicodeError):
            versions[name] = "unreadable"
    return versions


def report(python_version, versions):
    python_text = ".".join(map(str, python_version))
    rows = [("Python", ">=3.11", python_text, python_version[:2] >= (3, 11))]
    for name, expected in PINS.items():
        installed = versions[name]
        rows.append((name, expected, installed, installed == expected))

    print(f"{'Name':<15} {'Expected':<12} {'Installed':<15} Result")
    for name, expected, installed, matches in rows:
        status = "match" if matches else "review"
        print(f"{name:<15} {expected:<12} {installed:<15} {status}")
    return all(row[-1] for row in rows)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    parser.add_argument(
        "--local", action="store_true",
        help="Read this interpreter's package metadata in place of the synthetic example.",
    )
    args = parser.parse_args(argv)
    if args.local:
        print(f"Local metadata check for {SDK}")
        matches = report(sys.version_info[:3], local_versions())
        return 0 if matches else 1

    print(f"Synthetic example for {SDK}")
    report((3, 12, 0), {**PINS, "cffi": "2.0.0"})
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
