"""Which cards have the basic fields needed for a preview? Read reviewed records from stdin. No network access."""

import argparse
import json
import sys


def analyze(rows, args):
    from urllib.parse import urlsplit
    def inspect(r):
        missing = [key for key in ("title", "employer") if r[key] == "?"]
        url = r["url"]
        try:
            parsed = urlsplit(url)
            if (parsed.scheme != "https" or not parsed.hostname or parsed.username is not None
                    or any(c.isspace() for c in url) or chr(92) in url or parsed.port == 0):
                missing.append("url")
        except ValueError:
            missing.append("url")
        return dict(id=r["id"], review=missing)
    return [inspect(r) for r in rows]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    args = parser.parse_args()
    records = json.load(sys.stdin)
    if not isinstance(records, list) or not records:
        raise ValueError("Provide a nonempty JSON array")
    fields = "id title employer url".split()
    seen = set()
    rows = []
    for item in records:
        if not isinstance(item, dict) or set(item) != set(fields):
            raise ValueError("Expected fields " + ", ".join(fields))
        if any(not isinstance(v, str) or not v.strip() for v in item.values()):
            raise ValueError("Use nonempty strings and ? for missing evidence")
        row = {k: v.strip() for k, v in item.items()}
        if row["id"] == "?" or row["id"] in seen:
            raise ValueError("Supply a distinct known id for each row")
        seen.add(row["id"])
        rows.append(row)
    print(json.dumps(analyze(rows, args), indent=2, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except (ValueError, TypeError) as error:
        sys.exit(str(error))
