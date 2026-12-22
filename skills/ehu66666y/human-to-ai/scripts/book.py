"""Optional single-business local journal. Never exposed as a filesystem tool over MCP."""
import argparse
import json
import os
import sqlite3
import sys
from contextlib import closing
from pathlib import Path
from frontdesk import capture, desk, now, owner_note
from handoff import check, digest, merge, require, string, unique

LIMIT = 4_000_000
FILENAME = "handover.sqlite3"


def root(path, create):
    require(type(path) is str and path.strip() and not path.startswith(("//", "\\\\")), "choose a local private folder")
    folder = Path(path).expanduser().absolute()
    require(folder == folder.resolve() and not any(p.is_symlink() for p in (folder, *folder.parents)),
            "use the actual directory, not a link")
    skill = Path(__file__).resolve().parents[1]
    require(not folder.is_relative_to(skill), "keep live files outside the Skill")
    for parent in (folder, *folder.parents):
        require(not (parent / ".git").exists() and not (parent / "skills/human-to-ai/SKILL.md").exists(),
                "choose a folder outside the public repository")
    if create:
        require(not folder.exists() or (folder.is_dir() and not any(folder.iterdir())),
                "choose a new or empty directory")
        folder.mkdir(parents=True, mode=0o700, exist_ok=True)
    require(folder.is_dir(), "private folder missing")
    db = folder / FILENAME
    require(not db.is_symlink() and (not db.exists() or (db.is_file() and db.stat().st_nlink == 1)),
            "not a regular private journal")
    return db


def encode(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"), allow_nan=False)


def decode(raw):
    require(0 < len(raw) <= LIMIT, "missing or oversized JSON")
    value = json.loads(raw.decode("utf-8-sig"), object_pairs_hook=unique)
    require(type(value) is dict, "expected object")
    return value


def verify(con):
    head = history = None
    record, sequence = None, 0
    changes = []
    for seq, parent, revision, saved, code, raw in con.execute(
            "SELECT seq,parent,revision,saved,code,payload FROM journal ORDER BY seq"):
        require(seq == sequence + 1 and parent == head, "journal gap")
        entry = decode(raw)
        record = entry if record is None else merge(record, entry)
        check(record)
        require(revision == digest(record), "snapshot checksum mismatch")
        require(code == digest([history, seq, saved, parent, revision, entry]), "journal checksum mismatch")
        sequence, head, history = seq, revision, code
        changes.append({"number": seq, "revision": revision, "saved": saved, "events": len(record["events"])})
    require(record is not None, "empty journal; restore your verified export")
    return record, head, history, changes


def write(con, entry, record, parent, history, seq):
    state = check(record)
    require(len(encode(record).encode()) <= LIMIT, "too large for portable checkout")
    saved, revision = now(), state["revision"]
    code = digest([history, seq, saved, parent, revision, entry])
    con.execute("INSERT INTO journal VALUES (?,?,?,?,?,?)",
                (seq, parent, revision, saved, code, encode(entry).encode()))
    return {"number": seq, "revision": revision, "business": state["business"], "events": len(record["events"]),
            "status": "saved" if parent else "created", "authorization": False}


def run(path, command, payload=None, expect=None):
    creating = command in ("start", "restore")
    writes = creating or command in ("add", "append")
    db = root(path, creating)
    if creating:
        if command == "start":
            require(set(payload) <= {"text", "source", "label", "at", "business"} and "text" in payload,
                    "start needs one text observation")
            initial = capture(**payload)["snapshot"]
        else:
            initial = payload
        check(initial)
        if expect:
            require(digest(initial) == expect, "export differs from expected revision")
        require(len(encode(initial).encode()) <= LIMIT, "snapshot too large")
        handle = os.open(str(db), os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        os.close(handle)
    require(db.exists(), "no journal here; start with a new one or restore a copy")
    uri = db.as_uri()+"?mode="+("rw" if writes else "ro")
    with closing(sqlite3.connect(uri, uri=True, timeout=5, isolation_level=None)) as con:
        con.execute("PRAGMA trusted_schema=OFF")
        con.execute("PRAGMA synchronous=FULL")
        con.execute("BEGIN IMMEDIATE" if writes else "BEGIN")
        if creating:
            con.execute("CREATE TABLE journal(seq INTEGER PRIMARY KEY,parent TEXT,revision TEXT UNIQUE NOT NULL,"
                        "saved TEXT NOT NULL,code TEXT UNIQUE NOT NULL,payload BLOB NOT NULL)")
            result = write(con, initial, initial, None, None, 1)
        else:
            doc, rev, chain, changes = verify(con)
            if expect:
                require(rev == expect, "journal is not at the expected revision")
            if command == "history":
                result = {"checked": True, "revisions": changes}
            elif command == "read":
                result = doc
            elif command == "today":
                result = desk(doc, at=now())
            elif command == "note":
                result = {"revision":rev,"text":owner_note(doc,at=now())}
            else:
                require(command in ("add", "append") and type(payload) is dict and payload.get("base") == rev,
                        "stale base; reread and reconcile the latest changes")
                if command == "add":
                    require(set(payload) <= {"base","text","case","source","topic","level","replaces","at",
                                             "event_id","label"} and "text" in payload, "invalid new observation")
                    recorded = capture(snapshot=doc, **{k:v for k,v in payload.items() if k != "base"})
                    newer = recorded["snapshot"]
                    entry = {"business": doc["business"], "base": rev, "as_of": newer["as_of"],
                             "events": newer["events"][len(doc["events"]):]}
                else:
                    entry = payload
                    newer = merge(doc, entry)
                if digest(newer) == rev:
                    result = {"revision": rev, "status": "already_known"}
                else:
                    result = write(con, entry, newer, rev, chain, len(changes)+1)
        con.commit()
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices="start restore read history today note add append".split())
    parser.add_argument("--home", required=True, help="explicit private directory, never the public project")
    parser.add_argument("--expect", help="independently retained snapshot revision")
    parser.add_argument("--export", help="new .json snapshot or .txt note inside the private directory")
    args = parser.parse_args()
    require(not args.export or args.command in ("read","note"), "use read or note with --export")
    payload = decode(sys.stdin.buffer.read(LIMIT+1)) if args.command in ("start","restore","add","append") else None
    result = run(args.home, args.command, payload, args.expect)
    if args.export:
        name = string(args.export)
        note = args.command == "note"
        suffix = ".txt" if note else ".json"
        require(all(ch.isalnum() or ch in "-_." for ch in name) and name.endswith(suffix) and not name.startswith("."),
                "export name must be a simple file name ending in "+suffix)
        path = root(args.home, False).parent / name
        handle = os.open(str(path), os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        with os.fdopen(handle, "wb") as f:
            f.write(result["text"].encode("utf-8-sig") if note else encode(result).encode())
        result = {"revision": result["revision"] if note else digest(result), "exported": name}
    sys.stdout.buffer.write((encode(result)+"\n").encode())


if __name__ == "__main__":
    try:
        main()
    except (OSError, sqlite3.Error, ValueError, RecursionError, TypeError, KeyError, OverflowError) as exc:
        print("STOP:", exc, file=sys.stderr)
        sys.exit(2)
