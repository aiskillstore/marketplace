"""Merge host-downloaded public RSS 2.0 / Atom files. No network requests."""
from pathlib import Path
import json
import sys
from urllib.parse import urlsplit
import xml.etree.ElementTree as ET


def merge(paths):
    items = {}
    for path in paths:
        if path.stat().st_size > 2_000_000:
            raise ValueError("feed too large")
        data = path.read_text(encoding="utf-8-sig")
        if "<!DOCTYPE" in data.upper() or "<!ENTITY" in data.upper():
            raise ValueError("DTD not supported")
        for entry in ET.fromstring(data).iter():
            if entry.tag.split("}")[-1] not in ("item", "entry"):
                continue
            fields = {}
            for child in entry:
                tag = child.tag.split("}")[-1]
                if tag == "link" and child.get("rel", "alternate") != "alternate":
                    continue
                fields[tag] = (child.get("href") or child.text or "").strip()
            url = fields.get("link", "").split("#")[0]
            parsed = urlsplit(url)
            if not fields.get("title") or parsed.scheme != "https" or not parsed.hostname:
                continue
            row = items.setdefault(url, dict(title=fields["title"], url=url,
                                   date=fields.get("pubDate") or fields.get("published") or fields.get("updated"),
                                   sources=[]))
            if path.name not in row["sources"]:
                row["sources"].append(path.name)
    return list(items.values())


if __name__ == "__main__":
    if len(sys.argv) < 2:
        sys.exit("feeds.py FILE [FILE ...]")
    print(json.dumps(merge([Path(x) for x in sys.argv[1:]]), indent=2, ensure_ascii=False))

