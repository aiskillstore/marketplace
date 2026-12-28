"""Local checks and submission journal. Only the host controls the browser."""
import argparse
import hashlib
import importlib.util
import json
from pathlib import Path
import sqlite3
import statistics
import time
import sys
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("precheck", ROOT / "vendor/yuwen-publish-precheck/scripts/scan.py")
scanner = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(scanner)
CHECKS = "facts rights context platform ai_label preview".split()


def digest(value):
    return hashlib.sha256(json.dumps(value, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def inspect(d):
    version = digest({k: v for k, v in d.items() if k != "review"})
    text = "\n".join(d.get(k, "") for k in ("title", "body", "caption"))
    result = scanner.scan(text, d.get("commercial", False), set(d.get("industries", [])), 24)
    errors = []
    for k in ("topic", "title", "body", "cover", "declaration"):
        if not d.get(k, "").strip():
            errors.append(k)
    evidence = d.get("evidence", [])
    if not evidence or any(not e.get("claim", "").strip() or
                           not e.get("support", "").strip() or
                           urlsplit(e.get("url", "")).scheme != "https" or
                           not urlsplit(e["url"]).hostname for e in evidence):
        errors.append("evidence")
    review = d.get("review", {})
    if review.get("version") != version:
        errors.append("version")
    errors.extend(k for k in CHECKS if review.get(k) is not True)
    for hit in result["candidates"]:
        key = f"{hit['rule']}@{hit['start']}"
        hit["key"] = key
        if not review.get("reasons", {}).get(key, "").strip():
            errors.append(key)
    if result["warnings"] or result["personal_hits"]:
        errors.append("custom_rules")
    return dict(version=version, decision="HOLD" if errors else "READY",
                missing=errors, scan=result)


def rank(rows):
    best = {}
    for row in rows:
        scores = row["scores"]
        if len(scores) != 5 or any(type(n) is not int or not 0 <= n <= cap
                                   for n, cap in zip(scores, (30, 25, 20, 15, 10))):
            raise ValueError("scores out of range")
        key = row["topic"].strip().casefold()
        if key and sum(scores) >= 75 and sum(scores) > best.get(key, {}).get("score", 0):
            best[key] = dict(row, score=sum(scores))
    return sorted(best.values(), key=lambda x: -x["score"])[:10]


def report(rows):
    out = {}
    for age in (24, 72, 168):
        group = [r for r in rows if r["hours"] == age]
        if not group:
            continue
        reads = [r["reads"] for r in group if r.get("reads") is not None]
        paid = [r for r in group if r.get("settled") is True and
                r.get("income") is not None and r.get("reads") is not None]
        total = sum(r["reads"] for r in paid)
        income = sum(r["income"] for r in paid) if paid else None
        out[age] = dict(n=len(group), median_reads=statistics.median(reads) if reads else None,
                        settled_n=len(paid), income=income,
                        rpm=round(1000 * income / total, 3) if total else None)
    return out


def journal(path, cmd, d=None, receipt=None, now=None):
    now = int(time.time()) if now is None else now
    day = (now + 28800) // 86400
    path = Path(path)
    if path.name == ":memory:" or not str(path).strip():
        raise ValueError("persistent path required")
    path = path.resolve()
    if cmd == "init":
        path.touch(exist_ok=False)
    db = sqlite3.connect(path.as_uri() + "?mode=rw", uri=True, timeout=5)
    try:
        with db:
            db.execute("BEGIN IMMEDIATE")
            if cmd == "init":
                db.execute("CREATE TABLE jobs(id TEXT PRIMARY KEY, topic TEXT, body TEXT, ts INTEGER, status TEXT, receipt TEXT)")
                return dict(database=str(path))
            if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='jobs'").fetchone():
                raise ValueError("invalid ledger")
            if cmd == "reserve":
                check = inspect(d)
                if check["decision"] != "READY":
                    raise ValueError("review incomplete")
                token = check["version"]
                topic, body = [digest("".join(d[k].split()).casefold()) for k in ("topic", "body")]
                if db.execute("SELECT 1 FROM jobs WHERE status='unknown'").fetchone():
                    raise ValueError("reconcile unknown first")
                if db.execute("SELECT 1 FROM jobs WHERE id=? OR body=? OR (topic=? AND ts>?)",
                              (token, body, topic, now - 30*86400)).fetchone():
                    raise ValueError("duplicate")
                if db.execute("SELECT count(*) FROM jobs WHERE ts>=?", (day*86400-28800,)).fetchone()[0] >= 2:
                    raise ValueError("daily limit")
                if db.execute("SELECT 1 FROM jobs WHERE ts>?", (now-21600,)).fetchone():
                    raise ValueError("cooldown")
                db.execute("INSERT INTO jobs VALUES(?,?,?,?,'unknown','')", (token, topic, body, now))
                return dict(id=token, status="unknown")
            if cmd == "record":
                token, status, note = receipt
                if status not in ("pending", "live", "rejected") or not note.strip():
                    raise ValueError("bad receipt")
                cur = db.execute("UPDATE jobs SET status=?,receipt=? WHERE id=? AND (status='unknown' OR (status='pending' AND ?!='pending'))",
                                 (status, note, token, status))
                if not cur.rowcount:
                    raise ValueError("invalid state")
            return db.execute("SELECT id,ts,status,receipt FROM jobs ORDER BY ts DESC LIMIT 60").fetchall()
    finally:
        db.close()


def main():
    p = argparse.ArgumentParser()
    p.add_argument("command", choices=["init", "rank", "check", "report", "reserve", "record", "list"])
    p.add_argument("args", nargs="*")
    p.add_argument("--db", type=Path)
    a = p.parse_args()
    c = a.command
    if c in ("init", "list", "record", "reserve") and not a.db:
        p.error("--db is required")
    if c in ("init", "record", "list"):
        if len(a.args) != (3 if c == "record" else 0):
            p.error("record needs ID STATUS RECEIPT, list takes no arguments")
        return journal(a.db, c, receipt=a.args)
    if len(a.args) != 1:
        p.error("expected one JSON file")
    data = json.loads(Path(a.args[0]).read_text(encoding="utf-8-sig"))
    if c == "reserve":
        return journal(a.db, c, d=data)
    return {"rank": rank, "report": report, "check": inspect}[c](data)


if __name__ == "__main__":
    try:
        result = main()
        print(json.dumps(result, ensure_ascii=False, indent=2))
        if isinstance(result, dict) and result.get("decision") == "HOLD":
            sys.exit(2)
    except (ValueError, TypeError, KeyError, AttributeError, OSError, sqlite3.Error) as exc:
        sys.exit(str(exc))

