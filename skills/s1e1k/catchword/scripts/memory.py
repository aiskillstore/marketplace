"""Revision-bound long-term memory for a private Catchword ledger."""
import argparse
from datetime import datetime, timezone
import os
from pathlib import Path
import re
import sys
import unicodedata

if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parent))

import catchword as cw
import resume

FORMAT = "catchword-memory-1"
need = cw.need


def utc(value):
    need(type(value) is str and re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z", value),
         "Expected a UTC timestamp with second precision")
    try:
        return datetime.strptime(value, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
    except ValueError:
        raise ValueError("Invalid UTC timestamp") from None


def fingerprints(files):
    """Only operator-supplied paths can be opened. Stored aliases never select files."""
    paths = {}
    for spec in files:
        alias, sep, path = spec.partition("=")
        name = Path(path.replace("\\", "/")).as_posix()
        need(sep and cw.key(alias) not in paths, "Use unique file aliases")
        paths[alias] = name
    if not paths:
        return {}
    checked = resume.snapshot(list(paths.values()))
    return {k: checked[v] for k, v in paths.items()}


def unpack(state):
    cw.fields(state, ["format", "ledger", "guards", "digest"])
    ledger, guards = state["ledger"], state["guards"]
    need(state["format"] == FORMAT and state["digest"] == cw.mark([ledger, guards]),
         "Check memory integrity")
    idx = cw.index(ledger)
    need(type(guards) is dict and guards.keys() == idx[0].keys(), "Incomplete event guards")
    for guard in guards.values():
        cw.fields(guard, ["files"], ["until"])
        if "until" in guard:
            utc(guard["until"])
        need(type(guard["files"]) is dict and len(guard["files"]) <= 256, "Invalid bindings")
        for alias, digest in guard["files"].items():
            cw.key(alias)
            need(type(digest) is str and re.fullmatch("[0-9a-f]{64}", digest), "Invalid binding")
    return ledger, guards, idx


def record(batch, files=(), prior=None):
    """Pin only newly reviewed events. Never refresh a prior fingerprint in place."""
    cw.fields(batch, ["work", "entries"])
    need(type(batch["entries"]) is list and batch["entries"], "Supply reviewed events")
    earlier, guards = [], {}
    if prior is not None:
        old, saved, _ = unpack(prior)
        need(old["work"] == batch["work"], "Wrong work")
        earlier, guards = old["entries"], saved.copy()
    need(len(earlier) + len(batch["entries"]) <= 20000, "Memory event limit reached")
    pins = fingerprints(files)
    used, rows = set(), earlier.copy()
    for item in batch["entries"]:
        need(type(item) is dict and "id" in item, "Invalid event")
        row = item.copy()
        uid = cw.key(row["id"])
        need(uid not in guards, "Event ID already recorded")
        aliases = cw.ids(row.pop("evidence", []))
        need(set(aliases) <= pins.keys(), "Supply all evidence for new events")
        need(not row.get("withdraw") or not aliases and "until" not in row,
             "Withdrawals are permanent events")
        used.update(aliases)
        guards[uid] = {"files": {k: pins[k] for k in aliases}}
        if "until" in row:
            guards[uid]["until"] = row.pop("until")
        rows.append(row)
    need(used == pins.keys(), "Unused file alias")
    ledger = {"work": batch["work"], "entries": rows}
    state = dict(format=FORMAT, ledger=ledger, guards=guards, digest=cw.mark([ledger, guards]))
    need(cw.size(state) <= cw.LIMIT, "Memory exceeds 16 MiB")
    unpack(state)
    return state


def evaluate(state, files=(), *, now=None):
    ledger, guards, (events, heads, live, blocked) = unpack(state)
    pins = fingerprints(files)
    need(pins.keys() <= {k for g in guards.values() for k in g["files"]}, "Unknown evidence alias")
    at = datetime.now(timezone.utc) if now is None else now
    need(at.tzinfo is not None, "Timezone required")
    valid, reasons = set(), {}
    for uid, row in events.items():
        if uid not in live:
            if uid in blocked:
                reasons[uid] = "dependency"
            continue
        guard = guards[uid]
        if "until" in guard and at >= utc(guard["until"]):
            reasons[uid] = "expired"
        elif not guard["files"].keys() <= pins.keys():
            reasons[uid] = "unverified"
        elif any(pins[k] != v for k, v in guard["files"].items()):
            reasons[uid] = "changed"
        elif any(x not in valid for x in row.get("needs", [])):
            reasons[uid] = "dependency"
        else:
            valid.add(uid)
    return ledger, (events, heads, valid, reasons)


def inspect(state, files=(), *, now=None, name=None, depth=2):
    """Private diagnostic. Never send a keeper report to a reader."""
    ledger, (events, heads, live, reasons) = evaluate(state, files, now=now)
    if name is not None:
        report = cw.trace(ledger, name, depth)
        for uid, row in report["anchors"].items():
            if uid in reasons:
                row["state"] = reasons[uid]
            guard = state["guards"][uid]
            row["evidence"] = sorted(guard["files"])
            if "until" in guard:
                row["until"] = guard["until"]
        return report
    return {"private": True, "eligible": len(live), "invalid": reasons,
            "disputed": sorted(k for k, v in heads.items() if len(v) > 1),
            "withdrawn": sorted(k for k, v in heads.items()
                                if len(v) == 1 and events[next(iter(v))].get("withdraw"))}


def normalized(text):
    return unicodedata.normalize("NFKC", text).casefold()


def recall(state, audience, files=(), *, focus=(), terms=(), budget=4096, now=None):
    ledger, idx = evaluate(state, files, now=now)
    events, available = cw._available(idx, audience)
    required = cw.ids(list(focus))
    words = {normalized(cw.label(s).strip()) for s in terms}
    need(len(words) <= 12 and all(len(s) <= 128 for s in words), "Invalid search")
    # No matching or scoring of inaccessible text. Sort by explicit term overlap,
    # then by stable key. Event positions must never reveal hidden insertions.
    ranked = []
    cursors = []
    for name, uid in available.items():
        row = events[uid]
        if row["kind"] == "cursor":
            cursors.append(name)
        if words and row["kind"] == "fact" and name not in required:
            text = normalized(name + "\n" + row["text"])
            score = sum(term in text for term in words)
            if score:
                ranked.append((-score, name))
    need(len(cursors) == 1, "Expected one visible cursor")
    prefer = [name for _, name in sorted(ranked)[:128]]
    result = cw._choose(ledger, audience, required or cursors, prefer, budget,
                        prose=False, prepared=idx)
    if words:
        matched = any(any(term in normalized(k + "\n" + item[1]) for term in words)
                      for k, item in result["items"].items() if item[0] == "fact")
        need(matched, "No matching fact available within this scope and budget")
    return result


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="op", required=True)
    for op in ("record", "recall", "inspect"):
        p = sub.add_parser(op)
        p.add_argument("input", type=Path)
        p.add_argument("--file", action="append", default=[], metavar="ALIAS=PATH")
        if op == "record":
            p.add_argument("--prior", type=Path)
            p.add_argument("--out", type=Path, required=True)
        if op == "inspect":
            p.add_argument("--key")
            p.add_argument("--depth", type=int, default=2, choices=range(13))
        if op == "recall":
            p.add_argument("--for", required=True, dest="audience")
            p.add_argument("--focus", action="append", default=[])
            p.add_argument("--term", action="append", default=[])
            p.add_argument("--bytes", type=int, default=4096)
    a = parser.parse_args(argv)
    try:
        data = cw.read(a.input)
        if a.op == "record":
            prior = cw.read(a.prior) if a.prior is not None else None
            need(a.prior is None or prior is not None, "Expected prior memory")
            state = record(data, a.file, prior)
            with os.fdopen(os.open(a.out, os.O_WRONLY | os.O_CREAT | os.O_EXCL |
                                   getattr(os, "O_BINARY", 0), 0o600), "wb") as f:
                f.write(cw.raw(state) + b"\n")
            answer = {"recorded": len(data["entries"]), "digest": state["digest"]}
        elif a.op == "inspect":
            answer = inspect(data, a.file, name=a.key, depth=a.depth)
        else:
            answer = recall(data, a.audience, a.file, focus=a.focus, terms=a.term, budget=a.bytes)
        sys.stdout.buffer.write(cw.raw(answer) + b"\n")
        return 0
    except (ValueError, OSError, TypeError, RecursionError, OverflowError, KeyError):
        print("Memory unavailable. Check scope, evidence, expiry and budget privately.", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
