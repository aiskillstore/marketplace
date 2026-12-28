"""Compile an audience-specific continuation from a private, append-only ledger."""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import re
import sys

KINDS = ("cursor", "rule", "open", "fact")
TAG = re.compile(r"[a-z][a-z0-9-]{0,47}\Z")
LIMIT = 16 * 1024**2


def need(condition, message):
    if not condition:
        raise ValueError(message)


def key(value):
    need(type(value) is str and TAG.fullmatch(value), "Expected a short lowercase ID")
    return value


def unique(items):
    out = {}
    for name, value in items:
        need(name not in out, "Duplicate JSON key")
        out[name] = value
    return out


def fields(item, required, optional=()):
    need(
        type(item) is dict and set(required) <= item.keys() <= set(required) | set(optional),
        "Check required and unexpected fields",
    )


def ids(values, required=False):
    need(type(values) is list and (not required or values), "Expected a list of IDs")
    for value in values:
        key(value)
    need(len(set(values)) == len(values), "Repeated ID")
    return values


def label(text):
    need(type(text) is str and text.strip() and "\x00" not in text, "A nonempty string is required")
    text.encode("utf-8")
    return text


def raw(value):
    return json.dumps(
        value, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False
    ).encode("utf-8")


def mark(value):
    return hashlib.sha256(raw(value)).hexdigest()


def read(path):
    if str(path) == "-":
        buf = sys.stdin.buffer.read(LIMIT + 1)
    else:
        need(path.is_file() and not path.is_symlink(), "Expected a regular input file")
        with path.open("rb") as src:
            buf = src.read(LIMIT + 1)
    need(len(buf) <= LIMIT, "Input exceeds 16 MiB")
    return json.loads(buf.decode("utf-8-sig"), object_pairs_hook=unique)


def gate_text(gate):
    """Render one indivisible condition, narrow permission and continuing prohibition."""
    fields(gate, ["lang", "when", "actor", "allow", "deny"])
    lang = gate["lang"]
    need(lang in ("en", "zh"), "Use en or zh for a gated instruction")
    when, actor, allow, deny = (label(gate[k]).strip() for k in ("when", "actor", "allow", "deny"))
    need(
        allow.casefold() != deny.casefold()
        and all("\n" not in s and "\r" not in s for s in (when, actor, allow, deny)),
        "Separate allowed and forbidden actions",
    )
    if lang == "zh":
        return f"须等{when}，{actor}才可{allow}，此时仍不得{deny}。"
    return f"Only after {when} may {actor} {allow}. {actor} still may not {deny}."


def fixed_clause(item):
    """Keep the audience with its fact, or an obsolete cue with its replacement."""
    if type(item) is not dict:
        return label(item)
    if "when" in item:
        return gate_text(item)
    scope = "fact" in item or "only" in item
    pair = ("fact", "only") if scope else ("old", "now")
    fields(item, ["lang", *pair])
    lang = item["lang"]
    need(lang in ("zh", "en"), "Use zh or en for a paired clause")
    x, y = (label(item[k]).strip() for k in pair)
    need(
        x.casefold() != y.casefold()
        and all(len(v.splitlines()) == 1 and not v.endswith(tuple("。！？.!?；;")) for v in (x, y)),
        "Use distinct single-line fragments without terminal punctuation",
    )
    if scope:
        return f"{x}，仅限{y}。" if lang == "zh" else f"{x} (only for {y})."
    return f"{x}作废，{y}。" if lang == "zh" else f"{x} no longer applies. {y}."


def index(ledger):
    fields(ledger, ["work", "entries"])
    key(ledger["work"])
    stream = ledger["entries"]
    need(type(stream) is list and 0 < len(stream) <= 20000, "Expected 1 to 20,000 events")
    return _extend(stream)


def _extend(stream, prefix=None):
    """An already checked prefix stays immutable while the suffix is validated."""
    if prefix is None:
        events, heads, kinds = {}, {}, {}
    else:
        prior, prior_heads, _, _ = prefix
        events = prior.copy()
        heads = {k: v.copy() for k, v in prior_heads.items()}
        kinds = {k: events[next(iter(v))]["kind"] for k, v in heads.items()}
    for row in stream:
        fields(
            row,
            ["id", "key", "kind", "for", "source"],
            ["text", "needs", "replaces", "withdraw", "gate"],
        )
        uid, name = key(row["id"]), key(row["key"])
        need(uid not in events, "Event ID already used")
        kind = row["kind"]
        need(kind in KINDS and kinds.setdefault(name, kind) == kind, "Invalid or changed kind")
        label(row["source"])
        if row["for"] != ["*"]:
            ids(row["for"], True)
        parents = ids(row.get("needs", []))
        replaces = ids(row.get("replaces", []))
        current = heads.setdefault(name, set())
        need(set(replaces) <= current, "Only current heads of this same key can be replaced")
        for p in parents:
            need(
                p in events and events[p]["key"] != name and not events[p].get("withdraw"),
                "Dependencies must point to earlier assertions on other keys",
            )
        if "gate" in row:
            need(
                kind == "rule" and "text" not in row and "withdraw" not in row,
                "Use a gate instead of text on an active rule only",
            )
            row = dict(row, text=gate_text(row["gate"]))
        if "withdraw" in row:
            need(
                row["withdraw"] is True and replaces and "text" not in row and not parents,
                "A withdrawal needs a replaced head and no new assertion",
            )
        else:
            label(row.get("text"))
        current.difference_update(replaces)
        current.add(uid)
        events[uid] = row
    live, blocked = set(), {}
    # Only assertions declared earlier may be dependencies. One ordered pass suffices.
    for uid, row in events.items():
        if heads[row["key"]] != {uid} or row.get("withdraw"):
            continue
        obsolete = [p for p in row.get("needs", []) if p not in live]
        if obsolete:
            blocked[uid] = obsolete
        else:
            live.add(uid)
    return events, heads, live, blocked


def audit(ledger):
    events, heads, live, blocked = index(ledger)
    return {
        "work": ledger["work"],
        "events": len(events),
        "active": {events[i]["key"]: i for i in sorted(live)},
        "disputed": {k: sorted(h) for k, h in heads.items() if len(h) > 1},
        "withdrawn": sorted(
            k for k, h in heads.items() if len(h) == 1 and events[next(iter(h))].get("withdraw")
        ),
        "suspended": blocked,
        "superseded": len(events) - sum(map(len, heads.values())),
    }


def trace(ledger, name, depth=1):
    """A bounded lookup for the keeper. No narrative text enters this report."""
    events, heads, live, blocked = index(ledger)
    need(
        key(name) in heads and type(depth) is int and 0 <= depth <= 12,
        "Unknown key or invalid trace depth",
    )
    frontier = set(heads[name])
    seen = {}
    for _ in range(depth + 1):
        todo = set()
        for uid in sorted(frontier):
            row = events[uid]
            siblings = heads[row["key"]]
            if uid in live:
                status = "active"
            elif uid not in siblings:
                status = "superseded"
            elif len(siblings) > 1:
                status = "disputed"
            elif uid in blocked:
                status = "suspended"
            else:
                status = "withdrawn"
            needs = row.get("needs", [])
            replaces = row.get("replaces", [])
            seen[uid] = {
                "key": row["key"],
                "state": status,
                "source": row["source"],
                "needs": needs,
                "replaces": replaces,
            }
            todo.update(needs + replaces)
        frontier = todo - seen.keys()
        if not frontier:
            break
    return {"private": True, "anchors": seen, "not_expanded": sorted(frontier)}


def _visible(indexed, audience):
    """Compute in source order. The same prepared index can serve several readers."""
    key(audience)
    events, heads, live, _ = indexed
    visible = set()
    for uid, row in events.items():
        if uid in live and (row["for"] == ["*"] or audience in row["for"]):
            if all(p in visible for p in row.get("needs", [])):
                visible.add(uid)
    unresolved = set()
    for head in heads.values():
        for uid in head:
            row = events[uid]
            in_scope = row["for"] == ["*"] or audience in row["for"]
            if row["kind"] != "fact" and in_scope and not row.get("withdraw"):
                if uid not in visible:
                    unresolved.add(row["key"])
    by_key = {events[i]["key"]: i for i in visible}
    return by_key, unresolved


def _available(indexed, audience):
    """Expose neither a hidden fact nor a conclusion relying on it."""
    by_key, unresolved = _visible(indexed, audience)
    need(not unresolved, "Resolve an active instruction or checkpoint before packing")
    return indexed[0], by_key


def _closure(events, seeds, known):
    """Collect only prerequisites not already paid for. Long chains use no recursion."""
    extra, pending = set(), list(seeds)
    while pending:
        uid = pending.pop()
        if uid in known or uid in extra:
            continue
        extra.add(uid)
        pending.extend(events[uid].get("needs", []))
    return extra


def _item(row):
    return [row["kind"], row["text"]]


def size(value):
    """Canonical UTF-8 JSON including exactly one LF."""
    return len(raw(value)) + 1


def pack(ledger, audience, focus=(), *, prefer=(), context_bytes=LIMIT, since=None):
    """Select hard requirements first, then optional facts in explicit order."""
    return _choose(ledger, audience, focus, prefer, context_bytes, prose=False, since=since)


def _choose(ledger, audience, focus, prefer, context_bytes, *, prose, since=None, prepared=None):
    focus, prefer = sorted(ids(list(focus))), ids(list(prefer))
    need(
        len(prefer) <= 128 and not set(focus).intersection(prefer),
        "Use up to 128 different optional keys outside the required focus",
    )
    need(type(context_bytes) is int and 1 <= context_bytes <= LIMIT, "Invalid context budget")
    indexed = index(ledger) if prepared is None else prepared
    events, available = _available(indexed, audience)
    if since is not None:
        validate(since)
        need(
            since["for"] == audience and since["work"] == ledger["work"],
            "Use a fresh full packet for a new work, audience or scope",
        )
        # Compare against everything the reader may see. A fact merely falling
        # outside a narrower dependency closure is still authorized.
        removed = since["items"].keys() - available.keys()
        need(
            not _narrowed(indexed, audience, removed),
            "Visibility changed or prior keys are missing. Start a fresh authorized session",
        )
    need(set(focus + prefer) <= available.keys(), "A requested key is unavailable for this view")
    must = {uid for uid in available.values() if events[uid]["kind"] != "fact"}
    cursors = [events[uid]["key"] for uid in must if events[uid]["kind"] == "cursor"]
    need(len(cursors) == 1, "Exactly one visible continuation point is required")
    if prefer and not focus:
        # An empty focus already means all facts. The visible cursor names the core-only view.
        focus = cursors
    seeds = must | {available[name] for name in focus} if focus else set(available.values())
    wanted = _closure(events, seeds, set())
    view = {
        "format": "catchword-1",
        "work": ledger["work"],
        "for": audience,
        "focus": focus,
        "items": {events[i]["key"]: _item(events[i]) for i in sorted(wanted)},
    }
    used = len(prose_bytes(view)) if prose else size(view)
    need(used <= context_bytes, "Required context exceeds budget. Review the scope privately")
    costs = {}
    for name in prefer:
        uid = available[name]
        if uid in wanted:
            continue
        extra = _closure(events, [uid], wanted)
        # JSON counts the focus key too. Plain prose adds one LF per assertion.
        growth = 0 if prose else 1 + len(raw(name))
        for other in extra:
            if other not in costs:
                row = events[other]
                costs[other] = (
                    len(row["text"].encode("utf8")) + 1
                    if prose
                    else len(raw(row["key"])) + len(raw(_item(row))) + 2
                )
            growth += costs[other]
        if used + growth <= context_bytes:
            used += growth
            wanted.update(extra)
            focus.append(name)
            for other in sorted(extra):
                row = events[other]
                view["items"][row["key"]] = _item(row)
    focus.sort()
    if prefer:
        need((len(prose_bytes(view)) if prose else size(view)) == used, "Inconsistent byte count")
    if since is not None:
        need(since["focus"] == focus, "Use a fresh full packet for a different scope")
    return validate(view)


def validate(view):
    fields(view, ["format", "work", "for", "focus", "items"])
    need(view["format"] == "catchword-1", "Unsupported view")
    key(view["work"])
    key(view["for"])
    focus = ids(view["focus"])
    need(focus == sorted(focus), "Use a canonical focus order")
    items = view["items"]
    need(
        type(items) is dict and 1 <= len(items) <= 20000 and set(focus) <= items.keys(),
        "Missing view items",
    )
    cursors = 0
    for name, pair in items.items():
        key(name)
        need(type(pair) is list and len(pair) == 2 and pair[0] in KINDS, "Invalid view entry")
        label(pair[1])
        cursors += pair[0] == "cursor"
    need(cursors == 1, "Exactly one visible continuation point is required")
    return view


def delta(before, after):
    validate(before)
    validate(after)
    need(
        all(before[k] == after[k] for k in ("format", "work", "for", "focus")),
        "Use a fresh full packet for a new work, audience or scope",
    )
    a, b = before["items"], after["items"]
    return {
        "format": "catchword-delta-1",
        "base": mark(before),
        "target": mark(after),
        "drop": sorted(a.keys() - b.keys()),
        "put": {k: v for k, v in b.items() if a.get(k) != v},
    }


def apply(before, change):
    validate(before)
    fields(change, ["format", "base", "target", "drop", "put"])
    need(
        change["format"] == "catchword-delta-1" and change["base"] == mark(before),
        "Wrong base. Refresh from a full packet",
    )
    remove = set(ids(change["drop"]))
    update = change["put"]
    need(
        type(update) is dict and remove <= before["items"].keys() and remove.isdisjoint(update),
        "Invalid replacements",
    )
    items = {k: v for k, v in before["items"].items() if k not in remove}
    items.update(update)
    after = validate({**before, "items": items})
    need(
        mark(after) == change["target"] and change == delta(before, after),
        "Inconsistent changes. Get a new packet",
    )
    return after


def sync(current, before=None):
    """Send a full view on cold starts and ties. Delta requires the exact prior scope."""
    validate(current)
    if before is None:
        return current
    change = delta(before, current)
    return change if size(change) < size(current) else current


def restore(packet, before=None):
    """Expand either transport representation. Currency is checked separately by the keeper."""
    if isinstance(packet, dict) and packet.get("format") == "catchword-delta-1":
        need(before is not None, "A delta requires the retained packet")
        return apply(before, packet)
    current = validate(packet)
    if before is not None:
        validate(before)
        need(
            all(before[k] == current[k] for k in ("work", "for", "focus")),
            "Use a fresh full packet for a new work, audience or scope",
        )
    return current


def _snapshot(work, indexed, audience):
    """Whole authorized view for the keeper. Never hand a partial view to the reader."""
    events = indexed[0]
    visible, holds = _visible(indexed, audience)
    if holds or sum(events[i]["kind"] == "cursor" for i in visible.values()) != 1:
        return None
    return {
        "format": "catchword-1",
        "work": work,
        "for": audience,
        "focus": [],
        "items": {k: _item(events[i]) for k, i in visible.items()},
    }


def _sample(keys):
    """Keep the private receipt bounded even when a correction suspends a long chain."""
    return {"count": len(keys), "first": sorted(keys)[:12]}


def _narrowed(current, audience, removed):
    # If a fact is still active but now outside the recipient's view, its
    # absence is a visibility change. Do not quote a delta across this boundary.
    events, heads, live, _ = current
    if any(k not in heads for k in removed):
        return True
    return any(
        uid in live
        or (
            not events[uid].get("withdraw")
            and events[uid]["for"] != ["*"]
            and audience not in events[uid]["for"]
        )
        for k in removed
        for uid in heads[k]
    )


def _access_gap(before, audience, tail, events):
    """Check restrictions between two deliveries, even if the endpoints match.

    Walk only changed keys the recipient actually held, and their declared
    prerequisites. Each ancestor is visited at most once. Retirement of a
    proposition alone remains an ordinary correction.
    """
    if len(tail) < 2:
        return False
    seen = set()
    for row in tail:
        if row["key"] not in before["items"] or row.get("withdraw"):
            continue
        stack = [row["id"]]
        while stack:
            uid = stack.pop()
            if uid in seen:
                continue
            seen.add(uid)
            event = events[uid]
            if event["for"] != ["*"] and audience not in event["for"]:
                return True
            stack.extend(event.get("needs", []))
    return False


def _effect(work, previous, current, audience, tail):
    after = _snapshot(work, current, audience)
    if after is None:
        return {"action": "hold"}
    full = size(after)
    if full > LIMIT:
        return {"action": "hold", "reason": "view_limit"}
    before = _snapshot(work, previous, audience)
    gap = before is not None and _access_gap(before, audience, tail, current[0])
    if before == after:
        if gap:
            return {"action": "restart", "full_bytes": full, "transfer_bytes": full}
        return {"action": "unchanged", "full_bytes": full, "transfer_bytes": 0}
    if before is None:
        return {"action": "restart", "full_bytes": full, "transfer_bytes": full}
    diff = delta(before, after)
    narrowed = gap or _narrowed(current, audience, diff["drop"])
    amount = size(diff)
    action = "restart" if narrowed else ("delta" if amount < full else "full")
    return {
        "action": action,
        "full_bytes": full,
        "transfer_bytes": amount if action == "delta" else full,
        "put": _sample(diff["put"]),
        "drop": _sample(diff["drop"]),
    }


def _append(ledger, changes, previous, *, dispute=False):
    fields(changes, ["work", "entries"])
    work = ledger["work"]
    patch = changes["entries"]
    need(
        changes["work"] == work and isinstance(patch, list) and patch,
        "Use a nonempty change batch for the same work",
    )
    merged = {"work": work, "entries": ledger["entries"] + patch}
    need(len(merged["entries"]) <= 20000, "Expected at most 20,000 events")
    current = _extend(patch, previous)
    need(size(merged) <= LIMIT, "Updated ledger exceeds 16 MiB")
    edited = {e["key"] for e in patch}
    if not dispute:
        need(
            all(len(current[1][k]) == 1 for k in edited),
            "Replace every current head of each edited key or declare a dispute",
        )
    need(
        not any(e["id"] in current[3] for e in patch),
        "A new entry relies on a suspended or retired assertion",
    )
    return merged, current, edited


def amend(ledger, changes, audiences, *, dispute=False):
    """Append an explicit batch and forecast its effects before writing a new private ledger."""
    ids(audiences, True)
    need(len(audiences) <= 32, "Check up to 32 selected readers")
    previous = index(ledger)
    work = ledger["work"]
    merged, current, edited = _append(ledger, changes, previous, dispute=dispute)
    patch = changes["entries"]
    effects = {reader: _effect(work, previous, current, reader, patch) for reader in audiences}
    result = {
        "private": True,
        "appended": len(patch),
        "written": False,
        "suspended": _sample(set(current[3]) - set(previous[3])),
        "disputed": _sample({k for k in edited if len(current[1][k]) > 1}),
        "readers": effects,
        "ready": all(v["action"] != "hold" for v in effects.values()),
    }
    return merged, result


def _notice(view, language, previous=None, *, target=None, source=None):
    """Indexed text for a continuing reader. Only neutral keys and scoped assertions."""
    zh = language == "zh"
    kinds = dict(zip(KINDS, ("此刻", "限制", "未决", "事实") if zh else KINDS))
    target = (target or mark(view))[:12]
    if previous is None:
        title = f"整档 {target}，替换旧档。" if zh else f"Full {target}. Replace the prior reading."
        rows, drop = view["items"], []
    else:
        source = (source or mark(previous))[:12]
        title = (
            f"{source}→{target}，按键更新，其余保留。"
            if zh
            else f"{source} -> {target}. Update by key. Keep the rest."
        )
        # The caller has already validated both views and matched scope in _choose.
        prior, current = previous["items"], view["items"]
        rows = {k: v for k, v in current.items() if prior.get(k) != v}
        drop = sorted(prior.keys() - current.keys())
    parts = [title]
    if drop:
        parts.append(("撤销 " if zh else "Drop ") + " ".join(drop))
    for name in sorted(rows, key=lambda k: (KINDS.index(rows[k][0]), k)):
        kind, text = rows[name]
        quoted = json.dumps(text, ensure_ascii=False)
        for boundary in ("\x85", "\u2028", "\u2029"):
            quoted = quoted.replace(boundary, json.dumps(boundary)[1:-1])
        parts.append(f"{name} {kinds[kind]} {quoted}")
    return ("\n".join(parts) + "\n").encode("utf-8")


def relay(ledger, audience, *, previous=None, language="zh", focus=()):
    """Trusted keeper only. Never reopen an earlier private ledger in the reader's session."""
    need(language in ("zh", "en"), "Choose zh or en")
    if previous is None:
        return _notice(pack(ledger, audience, focus), language)
    before = pack(previous, audience, focus)
    count = len(previous["entries"])
    need(
        previous["work"] == ledger["work"] and previous["entries"] == ledger["entries"][:count],
        "Use an exact prior ledger from the same history",
    )
    prepared = index(ledger)
    current = _choose(
        ledger, audience, focus, (), LIMIT, prose=False, since=before, prepared=prepared
    )
    need(
        not _access_gap(before, audience, ledger["entries"][count:], prepared[0]),
        "Intermediate access restriction. Start a fresh authorized session",
    )
    return _short_notice(current, language, before)


def _short_notice(current, language, before, *, target=None, source=None):
    if before is None:
        return _notice(current, language, target=target)
    if current == before:
        return b""
    target = target or mark(current)
    change = _notice(current, language, before, target=target, source=source)
    # Each full row has a key, two spaces, a kind, quoted text and LF.
    # A conservative lower bound avoids ever rendering most full alternatives.
    if len(change) < 8 * len(current["items"]):
        return change
    whole = _notice(current, language, target=target)
    return change if len(change) < len(whole) else whole


def reading(view, language):
    """Human reading copy. The checked JSON view remains the synchronization base."""
    validate(view)
    names = {
        "zh": ["此刻", "仍然有效", "尚未决定", "相关事实"],
        "en": ["Now", "In force", "Still open", "Supporting facts"],
    }[language]
    parts = []
    for kind, title in zip(KINDS, names):
        items = sorted(
            (k, text) for k, (category, text) in view["items"].items() if category == kind
        )
        if items:
            parts.append(title)
            for _, text in items:
                parts.append("\n".join("  " + line for line in text.splitlines()))
            parts.append("")
    return "\n".join(parts).encode("utf-8")


def prose_bytes(view):
    """A one-way reading, with no IDs, speaker labels, metadata or hidden locators added."""
    validate(view)
    rows = sorted(view["items"].items(), key=lambda item: (KINDS.index(item[1][0]), item[0]))
    return "".join(pair[1] + "\n" for _, pair in rows).encode("utf-8")


def compose(ledger, audience, *, focus=(), prefer=(), maximum=LIMIT):
    return prose_bytes(_choose(ledger, audience, focus, prefer, maximum, prose=True))


_BREAK = re.compile(r"[\r\n;；。！？!?…]+|\.(?=\s|$)")


def _together(text, request):
    """Literal co-location check. Stop at a sentence break or semicolon."""
    fields(request, ["together"])
    values = request["together"]
    need(type(values) is list and 2 <= len(values) <= 8, "Group two to eight related phrases")
    phrases = [label(v) for v in values]
    need(len(set(phrases)) == len(phrases), "Use distinct related phrases")
    start = 0
    for gap in _BREAK.finditer(text):
        if gap.start() > start and all(text.find(v, start, gap.start()) >= 0 for v in phrases):
            return True
        start = gap.end()
    return all(text.find(v, start) >= 0 for v in phrases)


def proof(body, guard, audience):
    """Literal keeper checks. Return line-independent numbers, never guarded phrases."""
    fields(guard, ["for"], ["require", "exclude", "bytes", "gates"])
    need(key(audience) == key(guard["for"]), "Wrong reader for this checklist")
    groups, avoid = guard.get("require", []), guard.get("exclude", [])
    gates = guard.get("gates", [])
    need(type(gates) is list and len(gates) <= 64, "Use at most 64 gates")
    need(type(groups) is list, "Use a list of literal checks")
    ordinary = len(groups)
    groups = groups + [gate_text(g) for g in gates]
    budget = guard.get("bytes", LIMIT)
    need(type(budget) is int and 1 <= budget <= LIMIT, "Invalid reading limit")
    need(
        type(groups) is list
        and 1 <= len(groups) <= 64
        and type(avoid) is list
        and len(avoid) <= 64,
        "Use 1 to 64 required groups and up to 64 exclusions",
    )
    text = label(body.decode("utf-8-sig"))
    missing = []
    for i, group in enumerate(groups, 1):
        if isinstance(group, dict):
            if not _together(text, group):
                missing.append(i)
            continue
        if i > ordinary:
            if not re.search(r"(?:^|[\n\r。；;！？.!?])[ \t]*" + re.escape(group), text):
                missing.append(i)
            continue
        group = [group] if isinstance(group, str) else group
        need(type(group) is list and 1 <= len(group) <= 8, "Use one phrase or up to eight variants")
        phrases = [label(v) for v in group]
        if not any(v in text for v in phrases):
            missing.append(i)
    excluded = [i for i, v in enumerate(avoid, 1) if label(v) in text]
    return {
        "pass": not (missing or excluded or len(body) > budget),
        "bytes": len(body),
        "limit": budget,
        "missing": missing,
        "excluded": excluded,
    }


def fit(blocks, numbered=False):
    """Batch exact readings for a new audience. Keep hard clauses, never clip characters."""
    need(isinstance(blocks, list) and 1 <= len(blocks) <= 64, "Use 1 to 64 independent readings")
    sections = []
    for number, block in enumerate(blocks, 1):
        fields(block, ["bytes", "keep"], ["extra", "join", "guard"])
        limit = block["bytes"]
        hard, extra, join = block["keep"], block.get("extra", []), block.get("join", "")
        need(
            type(limit) is int
            and 1 <= limit <= LIMIT
            and type(hard) is list
            and hard
            and type(extra) is list
            and len(hard) + len(extra) <= 1000
            and join in ("", " ", "\n", "\n\n"),
            "Invalid reading limit, clauses or join",
        )

        def clause(v):
            s = fixed_clause(v)
            need(s == s.strip() and "\r" not in s, "Use complete clauses without outer whitespace")
            if numbered:
                need(not re.search(r"(?m)^\[[0-9]+\]$", s), "Keep numbering outside the reading")
            return s.encode("utf8")

        separator = join.encode("utf8")
        result = bytearray(separator.join(clause(s) for s in hard))
        excess = len(result) - limit
        if excess > 0:
            unit = "byte" if excess == 1 else "bytes"
            raise ValueError(
                f"Reading {number}: required clauses exceed the cap by {excess} {unit}. "
                "Condense without losing constraints."
            )
        for candidate in extra:
            need(type(candidate) is not dict or "when" in candidate, "Put paired clauses in keep")
            data = clause(candidate)
            if len(result) + len(separator) + len(data) <= limit:
                result.extend(separator)
                result.extend(data)
        if "guard" in block:
            guard = block["guard"]
            need(isinstance(guard, dict), "Invalid checklist")
            check = proof(bytes(result), guard, guard.get("for"))
            need(check["pass"], f"Reading {number}: check required and excluded phrases")
        prefix = f"[{number}]\n".encode("ascii") if numbered else b""
        sections.append(prefix + bytes(result))
    return b"\n".join(sections) + b"\n"


def _saved_prefix(ledger, receipt, lang):
    """Validate a private receipt against the corresponding prefix, once per batch."""
    fields(receipt, ["format", "count", "prefix", "language", "readers"])
    count = receipt["count"]
    need(
        receipt["format"] == "catchword-issue-1"
        and type(count) is int
        and 0 < count <= len(ledger["entries"])
        and receipt["language"] == lang
        and isinstance(receipt["readers"], dict),
        "Use the receipt for the matching indexed batch and language",
    )
    old = {"work": ledger["work"], "entries": ledger["entries"][:count]}
    need(receipt["prefix"] == mark(old), "Receipt and history disagree. Start fresh")
    return old, index(old)


def _forms(task):
    """Fit a complete note in one pass after reserving every clause's shortest form."""
    fields(task, ["clauses", "bytes"], ["aim", "guard", "join"])
    clauses = task["clauses"]
    limit = task["bytes"]
    target = task.get("aim", limit)
    need(type(target) is int and 1 <= target <= limit, "Check the preferred length")
    need(type(clauses) is list and 1 <= len(clauses) <= 512, "Use 1 to 512 required clauses")
    join = task.get("join", "")
    need(join in ("", " ", "\n", "\n\n"), "Choose an empty, space or line separator")
    separator = join.encode("utf8")
    options = []
    minimum = (len(clauses) - 1) * len(separator)
    for clause in clauses:
        group = [fixed_clause(clause)] if type(clause) in (str, dict) else clause
        need(type(group) is list and 1 <= len(group) <= 8, "Check the forms of each clause")
        forms = [label(s).encode("utf-8") for s in group]
        need(all(len(a) > len(b) for a, b in zip(forms, forms[1:])), "Order forms from long to short")
        options.append(forms)
        minimum += len(forms[-1])
    need(minimum <= limit, f"Even the shortest forms exceed the limit by {minimum-limit} bytes")
    room = max(0, target - minimum)
    chosen, parts = [], []
    for forms in options:
        for index0, form in enumerate(forms):
            extra = len(form) - len(forms[-1])
            if extra <= room:
                chosen.append(index0)
                parts.append(form)
                room -= extra
                break
    body = separator.join(parts)
    return body, body, {"forms": chosen, "minimum_bytes": minimum}


def _batch_reader(ledger, prepared, prior, receipt, role, task, lang, restart):
    """Use one parsed history for many readers. Never look up private data in reader output."""
    if ledger is None:
        if "clauses" in task:
            return _forms(task)
        fields(task, ["text", "bytes"], ["guard"])
        body = label(task["text"]).encode("utf-8")
        return body, body, {}
    if lang is None:
        fields(task, ["bytes"], ["guard", "focus", "prefer"])
        view = _choose(
            ledger,
            role,
            ids(task.get("focus", [])),
            ids(task.get("prefer", [])),
            task["bytes"],
            prose=True,
            prepared=prepared,
        )
        body = prose_bytes(view)
        return body, body, {}
    fields(task, ["bytes"], ["guard", "focus"])
    focus = ids(task.get("focus", []))
    before = None
    if prior is not None and not restart:
        old, prev_index = prior
        before = _choose(old, role, focus, (), LIMIT, prose=False, prepared=prev_index)
        stamp = receipt["readers"].get(role)
        need(
            type(stamp) is dict and stamp.get("state") == mark(before),
            "Missing reader or changed scope. Start a fresh authorized reading",
        )
    view = _choose(ledger, role, focus, (), LIMIT, prose=False, since=before, prepared=prepared)
    if before is not None:
        need(
            not _access_gap(before, role, ledger["entries"][receipt["count"]:], prepared[0]),
            "Intermediate access restriction. Start a fresh authorized session",
        )
    target = mark(view)
    body = _short_notice(view, lang, before, target=target,
                         source=stamp["state"] if before is not None else None)
    return body, prose_bytes(view) if "guard" in task else None, {"state": target}


def issue(request, *, ledger=None, language=None, receipt=None, restart=()):
    """Prepare all role files in memory. Do not emit a partial result on policy failure."""
    packets, saved, _ = _prepare(request, ledger, language, receipt, restart)
    return packets, saved


def advance(request, ledger, receipt, changes, *, restart=()):
    """Apply an approved change to the exact last delivery, with no model pass."""
    need(type(receipt) is dict and receipt.get("language") in ("zh", "en"),
         "Use an indexed receipt")
    need(type(changes) is dict, "Expected a change batch")
    return _prepare(request, ledger, receipt["language"], receipt, restart, changes)


def _prepare(request, ledger, language, receipt, restart, changes=None):
    need(type(request) is dict and 1 <= len(request) <= 32, "Use one to 32 readers")
    need(
        language in (None, "en", "zh") and (language is None or ledger is not None),
        "Indexed readings need a ledger and a supported language",
    )
    need(receipt is None or language is not None, "Use a receipt for indexed readings only")
    fresh = set(ids(list(restart)))
    need(
        not fresh or (receipt is not None and fresh <= request.keys()),
        "Restart only selected readers of a continuing batch",
    )
    if receipt is None:
        prepared = index(ledger) if ledger is not None else None
        prior = None
    else:
        fields(ledger, ["work", "entries"])
        stream = ledger["entries"]
        need(type(stream) is list and 0 < len(stream) <= 20000, "Expected 1 to 20,000 events")
        prior = _saved_prefix(ledger, receipt, language)
        if changes is None:
            prepared = _extend(stream[receipt["count"]:], prior[1])
        else:
            need(receipt["count"] == len(stream), "Ledger advanced past this receipt")
            need(set(request) == set(receipt["readers"]), "Reader set changed. Start fresh")
            ledger, prepared, _ = _append(ledger, changes, prior[1])
    saved = {"format": "catchword-issue-1" if language else "catchword-text-1", "readers": {}}
    if language:
        saved.update(count=len(ledger["entries"]), prefix=mark(ledger), language=language)
    packets = {}
    total = 0
    for position, (role, task) in enumerate(request.items(), 1):
        need(
            not re.fullmatch(r"con|nul|prn|aux|(?:com|lpt)[1-9]", key(role)),
            "Choose a portable reader ID",
        )
        need(
            type(task) is dict and type(task.get("bytes")) is int and 1 <= task["bytes"] <= LIMIT,
            "Give each reader a positive byte limit",
        )
        try:
            body, whole, stamp = _batch_reader(
                ledger, prepared, prior, receipt, role, task, language, role in fresh
            )
            if "guard" in task:
                need(proof(whole, task["guard"], role)["pass"], "Private checklist failed")
            need(len(body) <= task["bytes"], f"Over the limit by {len(body) - task['bytes']} bytes")
        except ValueError as exc:
            # Only fixed validation messages are safe to show to the keeper.
            raise ValueError(f"Reader {position}. {exc}") from None
        saved["readers"][role] = dict(stamp, bytes=len(body))
        total += len(body)
        need(total <= LIMIT, "Split batches above 16 MiB")
        if body:
            packets[role + ".txt"] = body
    return packets, saved, ledger


def _private_path(path):
    import stat

    for parent in (path.absolute(), *path.absolute().parents):
        if parent.is_symlink():
            return False
        if parent.exists() and (
            getattr(parent.lstat(), "st_file_attributes", 0)
            & getattr(stat, "FILE_ATTRIBUTE_REPARSE_POINT", 1024)
        ):
            return False
    return True


def _issue_command(a):
    # The destination is a private staging folder. Files are never sent automatically.
    need(sum(str(p) == "-" for p in (a.request, a.ledger, a.since, a.append)) <= 1,
         "Use stdin once")
    request = read(a.request)
    ledger = read(a.ledger) if a.ledger is not None else None
    prior = read(a.since) if a.since is not None else None
    need(a.ledger is None or ledger is not None, "Invalid ledger")
    need(a.since is None or prior is not None, "Invalid receipt")
    if a.append is not None:
        need(a.save_ledger and a.out and ledger is not None and prior is not None,
             "An advance requires the ledger, receipt, new ledger path and new receipt path")
        need(type(prior) is dict and a.indexed in (None, prior.get("language")),
             "Keep the prior language")
        packets, saved, updated = advance(request, ledger, prior, read(a.append), restart=a.restart)
        path = a.save_ledger
        need(_private_path(path) and not path.exists() and path.parent.is_dir()
             and not path.resolve().is_relative_to(a.to.resolve())
             and not a.to.resolve().is_relative_to(path.resolve())
             and path.resolve() != a.out.resolve(), "Choose a separate new private ledger path")
    else:
        need(a.save_ledger is None, "Use --save-ledger with --append")
        packets, saved = issue(
            request, ledger=ledger, language=a.indexed, receipt=prior, restart=a.restart
        )
    report = raw(saved) + b"\n"
    need(len(report) <= a.bytes, "Private receipt exceeds budget")
    dest = a.to
    need(
        _private_path(dest)
        and dest.parent.is_dir()
        and (not dest.exists() or dest.is_dir() and not any(dest.iterdir())),
        "Use a new or empty private directory without links",
    )
    if a.out is not None:
        need(
            _private_path(a.out)
            and not a.out.exists()
            and a.out.parent.is_dir()
            and not a.out.resolve().is_relative_to(dest.resolve())
            and a.out.resolve() != dest.resolve(),
            "Save the receipt separately in a new private file",
        )
    dest.mkdir(mode=0o700, exist_ok=True)
    for name, body in packets.items():
        with (dest / name).open("xb") as f:
            f.write(body)
    for name, body in packets.items():
        path = dest / name
        need(
            not path.is_symlink() and path.stat().st_nlink == 1 and path.read_bytes() == body,
            "Incomplete staging. Discard this batch",
        )
    need({p.name for p in dest.iterdir()} == set(packets), "Staging changed. Discard this batch")
    if a.append is not None:
        # The new receipt is the commit marker. Never use an incomplete batch.
        with a.save_ledger.open("xb") as f:
            f.write(raw(updated))
    if a.out is not None:
        with a.out.open("xb") as f:
            f.write(report)
    else:
        sys.stdout.buffer.write(report)
    return 0


def command(argv):
    cli = argparse.ArgumentParser(description=__doc__)
    subs = cli.add_subparsers(dest="op", required=True)
    for name, desc in [
        ("issue", "Stage a checked batch for several readers using one private receipt"),
        ("audit", "Inspect disputed and suspended assertions privately"),
        ("relay", "Provide an indexed reading or a checked update for a continuing reader"),
        ("amend", "Check a batch of new events and identify affected readers privately"),
        ("compose", "Fit exact prose to a reader budget, keeping required assertions intact"),
        ("fit", "Join required and optional clauses for one or more short readings"),
        ("proof", "Check a draft against private required phrases, exclusions and byte limit"),
        ("trace", "Retrieve source locators for the keeper only"),
        ("pack", "Compile the current view for one audience"),
        ("sync", "Choose the smaller valid full view or delta"),
        ("receive", "Restore a transfer and verify against the current ledger before use"),
        ("check", "Compare a packet against the current ledger"),
        ("apply", "Update a retained packet using a matching delta"),
    ]:
        p = subs.add_parser(name, help=desc)
        if name == "issue":
            p.add_argument("request", type=Path, help="Reader map or - for stdin")
            p.add_argument(
                "--to",
                type=Path,
                required=True,
                help="New or empty private folder for role.txt files",
            )
            p.add_argument(
                "--ledger", type=Path, help="Compile from this private ledger instead of drafts"
            )
            p.add_argument(
                "--indexed", choices=("zh", "en"), help="Prepare keyed text for continuing readers"
            )
            p.add_argument("--since", type=Path, help="Previous private receipt for these readers")
            p.add_argument("--append", type=Path, help="Apply only these approved new events")
            p.add_argument("--save-ledger", type=Path, help="Save the advanced ledger separately")
            p.add_argument(
                "--restart",
                action="append",
                default=[],
                metavar="ROLE",
                help="Use a new session and a full authorized reading",
            )
        elif name == "apply":
            p.add_argument("before", type=Path)
            p.add_argument("change", type=Path)
        elif name == "fit":
            p.add_argument("drafts", type=Path, help="JSON list of readings or -")
            p.add_argument(
                "--numbered", action="store_true", help="Add [1], [2]… on separate lines"
            )
        elif name == "proof":
            p.add_argument("draft", type=Path)
            p.add_argument("--guard", type=Path, required=True, help="private reader checklist")
            p.add_argument("--for", dest="audience", required=True)
        else:
            p.add_argument("ledger", type=Path)
        if name == "relay":
            p.add_argument("--for", dest="audience", required=True)
            p.add_argument("--lang", choices=("zh", "en"), default="zh")
            p.add_argument("--focus", action="append", default=[], help="same focus across updates")
            p.add_argument("--after", type=Path, help="prior authorized keeper ledger")
        if name == "amend":
            p.add_argument("changes", type=Path, help="same work with only the new entries")
            p.add_argument("--for", dest="audiences", required=True, action="append")
            p.add_argument("--dispute", action="store_true", help="allow competing heads")
            p.add_argument(
                "--save-ledger", type=Path, help="new private file only after checks pass"
            )
        if name == "trace":
            p.add_argument("key")
            p.add_argument("--depth", type=int, default=1)
        if name in ("pack", "sync", "receive", "check", "compose"):
            p.add_argument("--for", dest="audience", required=True)
            p.add_argument("--focus", action="append", default=[], help="required key, repeatable")
            p.add_argument(
                "--prefer", action="append", default=[], help="optional key in priority order"
            )
            if name != "compose":
                p.add_argument(
                    "--context-bytes",
                    type=int,
                    default=LIMIT,
                    help="full JSON view limit including LF",
                )
            else:
                p.add_argument(
                    "--guard", type=Path, help="block output unless a private checklist passes"
                )
        if name in ("sync", "receive"):
            p.add_argument("--since", type=Path, help="retained full JSON view of this scope")
        if name == "receive":
            p.add_argument(
                "--reading", choices=("zh", "en"), help="verified plain text for a reader"
            )
        if name == "pack":
            g = p.add_mutually_exclusive_group()
            g.add_argument("--since", type=Path, help="retained JSON view of the same scope")
            g.add_argument("--reading", choices=("zh", "en"), help="plain text for a reader")
        if name in ("check", "receive"):
            p.add_argument("packet", type=Path)
        p.add_argument("--out", type=Path, help="write to a new path, never replace")
        p.add_argument("--bytes", type=int, default=LIMIT, help="maximum output bytes including LF")
    a = cli.parse_args(argv)
    need(1 <= a.bytes <= LIMIT, "Invalid output budget")
    if a.op == "issue":
        return _issue_command(a)
    if a.op == "amend":
        need(not (a.save_ledger and a.out), "Use stdout for the receipt when saving a ledger")
        merged, result = amend(read(a.ledger), read(a.changes), a.audiences, dispute=a.dispute)
        if a.save_ledger and result["ready"]:
            result["written"] = True
            need(size(result) <= a.bytes, "Private receipt exceeds budget")
            with a.save_ledger.open("xb") as f:
                f.write(raw(merged) + b"\n")
    elif a.op == "fit":
        result = fit(read(a.drafts), a.numbered)
    elif a.op == "proof":
        if str(a.draft) == "-":
            draft = sys.stdin.buffer.read(LIMIT + 1)
        else:
            need(a.draft.is_file() and not a.draft.is_symlink(), "Expected a regular draft")
            with a.draft.open("rb") as src:
                draft = src.read(LIMIT + 1)
        need(len(draft) <= LIMIT, "Draft exceeds 16 MiB")
        result = proof(draft, read(a.guard), a.audience)
    elif a.op == "relay":
        previous = read(a.after) if a.after is not None else None
        need(a.after is None or previous is not None, "Invalid prior keeper ledger")
        result = relay(
            read(a.ledger), a.audience, previous=previous, language=a.lang, focus=a.focus
        )
    elif a.op == "compose":
        guard = read(a.guard) if a.guard is not None else None
        if a.guard is not None:
            need(isinstance(guard, dict), "Invalid checklist")
        maximum = min(a.bytes, guard.get("bytes", LIMIT)) if guard is not None else a.bytes
        result = compose(
            read(a.ledger), a.audience, focus=a.focus, prefer=a.prefer, maximum=maximum
        )
        if guard is not None:
            receipt = proof(result, guard, a.audience)
            if not receipt["pass"]:
                print(raw(receipt).decode("ascii"), file=sys.stderr)
                return 1
    elif a.op == "apply":
        result = apply(read(a.before), read(a.change))
    elif a.op == "audit":
        result = audit(read(a.ledger))
    elif a.op == "trace":
        result = trace(read(a.ledger), a.key, a.depth)
    else:
        since = getattr(a, "since", None)
        before = read(since) if since is not None else None
        need(since is None or before is not None, "Invalid retained packet")
        current = pack(
            read(a.ledger),
            a.audience,
            a.focus,
            prefer=a.prefer,
            context_bytes=a.context_bytes,
            since=before,
        )
        if a.op == "pack":
            result = current if a.since is None else delta(before, current)
        elif a.op == "sync":
            result = sync(current, before)
        elif a.op == "receive":
            result = restore(read(a.packet), before)
            if result != current:
                print("Packet does not match the current authorized view.", file=sys.stderr)
                return 1
        else:
            actual = validate(read(a.packet))
            result = {"matches": actual == current}
    if a.op in ("compose", "fit", "relay"):
        body = result
    elif getattr(a, "reading", None):
        body = reading(result, a.reading)
    else:
        body = raw(result) + b"\n"
    need(len(body) <= a.bytes, "View exceeds budget. Narrow the focus or revise the ledger")
    if a.out is None:
        sys.stdout.buffer.write(body)
    else:
        with a.out.open("xb") as f:
            f.write(body)
    if a.op == "amend" and not result["ready"]:
        return 1
    if a.op == "proof" and not result["pass"]:
        return 1
    if a.op == "check" and not result["matches"]:
        return 1
    if a.op == "audit" and (result["disputed"] or result["suspended"]):
        return 1
    return 0


def main(argv=None):
    try:
        return command(argv)
    except (OSError, UnicodeError, TypeError, RecursionError, OverflowError, json.JSONDecodeError):
        print("Check input format, file access and output location.", file=sys.stderr)
        return 2
    except ValueError as exc:
        print(str(exc), file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
