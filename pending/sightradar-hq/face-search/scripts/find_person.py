#!/usr/bin/env python3
"""Index a folder of photos into a SightRadar collection and find a person in it.

Standard library only. Reads the API key from SIGHTRADAR_API_KEY.

  find_person.py estimate <folder>
  find_person.py index <collection> <folder> --yes
  find_person.py search <collection> <selfie> [--limit 50] [--threshold 0.6]
  find_person.py balance

`index` and `search` spend credits (93 per photo). `index` prints the cost and
stops unless --yes is given. The photo id of each file is its path relative to
<folder> with "/" written as ":" (ids with a slash cannot be deleted one by one),
and search results carry the matching file path.
"""
import argparse
import hashlib
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid

API = os.environ.get("SIGHTRADAR_API_URL", "https://api.sightradar.com").rstrip("/")
EXTS = {".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif", ".tif", ".tiff", ".gif", ".bmp"}
MAX_BYTES = 30 * 1024 * 1024
CREDITS_PER_PHOTO = 93
USD_PER_CREDIT = 0.00001
RETRYABLE = {429, 502, 503, 504}


def die(msg, code=1):
    print("error: " + msg, file=sys.stderr)
    sys.exit(code)


def api_key():
    key = os.environ.get("SIGHTRADAR_API_KEY", "").strip()
    if not key:
        die("SIGHTRADAR_API_KEY is not set. Create a key at https://sightradar.com/dashboard/keys", 3)
    return key


def request(method, path, body=None, headers=None):
    """Return (status, parsed JSON or {}). Retries 429/5xx with backoff."""
    hdrs = {
        "Authorization": "Bearer " + api_key(),
        "User-Agent": "sightradar-skills/1.0 (find_person.py)",
        "Accept": "application/json",
    }
    hdrs.update(headers or {})
    for attempt in range(5):
        req = urllib.request.Request(API + path, data=body, method=method, headers=hdrs)
        try:
            with urllib.request.urlopen(req, timeout=120) as resp:
                status, raw = resp.status, resp.read()
        except urllib.error.HTTPError as e:
            status, raw = e.code, e.read()
        except (urllib.error.URLError, TimeoutError) as e:
            status, raw = 0, json.dumps({"error": str(e)}).encode()
        if (status in RETRYABLE or status == 0) and attempt < 4:
            time.sleep(min(2 ** attempt, 20))
            continue
        try:
            data = json.loads(raw.decode("utf-8") or "{}")
        except ValueError:
            data = {"error": raw[:200].decode("utf-8", "replace")}
        return status, data
    return status, data


def multipart(fields, file_path):
    boundary = "----sightradar" + uuid.uuid4().hex
    parts = []
    for name, value in fields.items():
        parts.append(
            ("--%s\r\nContent-Disposition: form-data; name=\"%s\"\r\n\r\n%s\r\n" % (boundary, name, value)).encode()
        )
    filename = os.path.basename(file_path).replace('"', "")
    with open(file_path, "rb") as f:
        content = f.read()
    parts.append(
        ("--%s\r\nContent-Disposition: form-data; name=\"file\"; filename=\"%s\"\r\n"
         "Content-Type: application/octet-stream\r\n\r\n" % (boundary, filename)).encode()
        + content + b"\r\n"
    )
    parts.append(("--%s--\r\n" % boundary).encode())
    return b"".join(parts), "multipart/form-data; boundary=" + boundary, hashlib.sha256(content).digest()


def list_photos(folder):
    if not os.path.isdir(folder):
        die("not a folder: " + folder, 2)
    photos, skipped = [], []
    for root, dirs, files in os.walk(folder):
        dirs[:] = sorted(d for d in dirs if not d.startswith("."))
        for name in sorted(files):
            if name.startswith(".") or os.path.splitext(name)[1].lower() not in EXTS:
                continue
            full = os.path.join(root, name)
            rel = os.path.relpath(full, folder).replace(os.sep, "/")
            if os.path.getsize(full) > MAX_BYTES:
                skipped.append(rel)
            else:
                photos.append((rel, full))
    return photos, skipped


def photo_id(rel):
    return rel.replace("/", ":")


def cost_line(n):
    credits = n * CREDITS_PER_PHOTO
    usd = credits * USD_PER_CREDIT
    return "%d photos x %d credits = %d credits (about $%s)" % (
        n, CREDITS_PER_PHOTO, credits, ("%.2f" % usd) if usd >= 1 else ("%.4f" % usd))


def err_text(status, data):
    return "HTTP %s %s" % (status, data.get("error_code") or data.get("error") or data.get("detail") or "")


def cmd_balance(_args):
    status, data = request("GET", "/v1/wallet")
    if status != 200:
        die(err_text(status, data), 3 if status in (401, 403) else 1)
    print(json.dumps(data))


def cmd_estimate(args):
    photos, skipped = list_photos(args.folder)
    print(cost_line(len(photos)))
    if skipped:
        print("%d files over 30 MB would be skipped" % len(skipped))


def cmd_index(args):
    photos, skipped = list_photos(args.folder)
    if not photos:
        die("no image files found in " + args.folder, 2)
    print(cost_line(len(photos)), file=sys.stderr)
    if not args.yes:
        die("re-run with --yes to index (this spends credits)", 2)
    col = urllib.parse.quote(args.collection, safe="")
    summary = {"collection_id": args.collection, "photos": 0, "faces": 0, "no_face": [], "already_indexed": 0,
               "failed": [], "skipped_too_large": skipped}
    for i, (rel, full) in enumerate(photos, 1):
        body, ctype, digest = multipart({"photoId": photo_id(rel)}, full)
        # Same collection + path + file content -> same key, so a re-run never charges twice.
        key = "idx-" + hashlib.sha256((args.collection + "\0" + rel + "\0").encode() + digest).hexdigest()[:40]
        status, data = request("POST", "/v1/collections/%s/index" % col, body,
                               {"Content-Type": ctype, "Idempotency-Key": key})
        if status == 200:
            summary["photos"] += 1
            summary["faces"] += int(data.get("indexed") or 0)
            if not data.get("indexed"):
                summary["no_face"].append(rel)
        elif status == 409:
            summary["already_indexed"] += 1
        elif status in (401, 402, 403):
            summary["failed"].append({"photo_id": rel, "error": err_text(status, data)})
            print(json.dumps(summary, indent=2))
            die("stopped at photo %d of %d: %s" % (i, len(photos), err_text(status, data)), 4 if status == 402 else 3)
        else:
            summary["failed"].append({"photo_id": rel, "error": err_text(status, data)})
        print("[%d/%d] %s -> %s" % (i, len(photos), rel, status), file=sys.stderr)
    print(json.dumps(summary, indent=2))
    if summary["failed"]:
        sys.exit(1)


def cmd_search(args):
    if not os.path.isfile(args.selfie):
        die("not a file: " + args.selfie, 2)
    fields = {"limit": str(args.limit)}
    if args.threshold is not None:
        fields["threshold"] = str(args.threshold)
    body, ctype, _ = multipart(fields, args.selfie)
    col = urllib.parse.quote(args.collection, safe="")
    status, data = request("POST", "/v1/collections/%s/search" % col, body, {"Content-Type": ctype})
    if status != 200:
        die(err_text(status, data), 4 if status == 402 else 1)
    matches = [dict(m, file=str(m.get("photo_id", "")).replace(":", "/")) for m in data.get("matches", [])]
    out = {"collection_id": args.collection, "matches": matches}
    if data.get("reason"):
        out["reason"] = data["reason"]
    print(json.dumps(out, indent=2))


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("balance", help="show the credit balance (free)").set_defaults(fn=cmd_balance)
    e = sub.add_parser("estimate", help="count photos and print the indexing cost (no API call)")
    e.add_argument("folder")
    e.set_defaults(fn=cmd_estimate)
    i = sub.add_parser("index", help="index every image in a folder (93 credits per photo)")
    i.add_argument("collection")
    i.add_argument("folder")
    i.add_argument("--yes", action="store_true", help="confirm the spend")
    i.set_defaults(fn=cmd_index)
    s = sub.add_parser("search", help="find the photos that contain the person in a selfie (93 credits)")
    s.add_argument("collection")
    s.add_argument("selfie")
    s.add_argument("--limit", type=int, default=50)
    s.add_argument("--threshold", type=float, default=None, help="minimum cosine similarity, 0 to 1")
    s.set_defaults(fn=cmd_search)
    args = p.parse_args()
    args.fn(args)


if __name__ == "__main__":
    main()
