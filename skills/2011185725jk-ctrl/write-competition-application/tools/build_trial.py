"""Build the self-contained trial from public case metadata only. No network access."""
from base64 import b64encode
from hashlib import sha256
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

if __package__:
    from .brand import MARK, illustration, write_banners
    from .collections_site import build_guides, list_guides
else:
    from brand import MARK, illustration, write_banners
    from collections_site import build_guides, list_guides


ROOT = Path(__file__).resolve().parents[1]
KINDS = {"showcase", "fulltext", "deck", "speech", "excerpt", "award_list"}
FIELDS = "key title year event track school country level award kind summary locator".split()


def link(value):
    if not isinstance(value, str) or re.search(r'[\s\\\x00-\x1f\x7f]', value):
        return ""
    try:
        url = urlsplit(value)
        if url.scheme == "https" and url.hostname and url.username is None and url.port in (None, 443):
            return value
    except ValueError:
        pass
    return ""


def cases():
    data = json.loads((ROOT / "references/case-sources.json").read_text(encoding="utf-8"))
    for row in data["cases"]:
        if row.get("verified") is not True or row.get("kind") not in KINDS:
            continue
        record = {k: row[k] for k in FIELDS if isinstance(row.get(k), str) and row[k].strip()}
        record["topics"] = [s for s in row.get("topics", []) if isinstance(s, str) and s.strip()]
        for field in ("page", "proof_url", "url"):
            if field == "url" and row.get("span"):
                continue
            if href := link(row.get(field)):
                record[field] = href
        if all(record.get(f) for f in ("title", "event", "award", "page", "proof_url")):
            yield record


def main():
    rows = list(cases())
    if not rows:
        raise ValueError("No verified public case metadata found")
    data = json.dumps(rows, ensure_ascii=False, separators=(",", ":"))
    data = data.replace("<", r"\u003c").replace(">", r"\u003e").replace("&", r"\u0026")
    html = Path(__file__).with_name("trial-template.html").read_text(encoding="utf-8")
    keys = [r.get("key", "") for r in rows]
    if len(set(keys)) != len(keys) or not all(re.fullmatch(r"[a-zA-Z0-9._-]+", k) for k in keys):
        raise ValueError("Public entries need unique link-safe keys")
    write_banners(ROOT)
    build_guides(ROOT / "docs", rows, MARK)
    html = html.replace("@GUIDES@", list_guides())
    html = html.replace('@MARK@', MARK).replace('@FIGURE@', illustration())
    for tag in ("style", "script"):
        content, = re.findall(f"<{tag}>(.*?)</{tag}>", html, re.S)
        digest = b64encode(sha256(content.encode()).digest()).decode()
        html = html.replace("@" + tag.upper() + "_HASH@", digest)
    target = ROOT / "docs/index.html"
    target.parent.mkdir(exist_ok=True)
    target.write_bytes(html.replace("@COUNT@", str(len(rows))).replace("@DATA@", data).encode())
    print(f"Built docs/index.html ({len(rows)} public records, {target.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
