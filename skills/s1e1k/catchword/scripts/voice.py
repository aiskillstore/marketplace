"""Scoped voice cues. Private inputs never become part of a factual packet."""

from collections import Counter
from pathlib import Path
from threading import Lock
import argparse
import re
import sys
import unicodedata

if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parent))

from catchword import fields, ids, key, label, mark, need, raw, read, index, _visible


# Closed vocabulary. Extracted text, identifiers and citations cannot enter style output.
MOVES = {
    "brief": ("一句收住", "Stop after one sentence"),
    "dry": ("轻轻打趣，不解释笑点", "Use dry humor without explaining it"),
    "deflect": ("略过具体数值，不给范围", "Give no figure or range"),
    "ask": ("用一个具体问题回应", "Ask one specific question"),
    "direct": ("先给结论", "Lead with the answer"),
    "warm": ("语气亲切", "Use a warm tone"),
    "plain": ("说常用词", "Use everyday words"),
    "ground": ("从一处可查的细节说起", "Start with one verified detail"),
    "pause": ("留给对方接话", "Leave room to respond"),
}
NONE = {"use": "none"}


def survey(doc):
    """Aggregate a trusted export with positive speaker, topic and use labels.

    Filtering is by metadata, never by a quoted name in the body. Only count
    unquoted first-party messages explicitly selected for analysis. No examples,
    names, topics or source locators leave the private file.
    """
    fields(doc, ["turns"])
    turns = doc["turns"]
    need(type(turns) is list and len(turns) <= 100000, "Expected a list of turns")
    lengths, endings = Counter(), Counter()
    for turn in turns:
        fields(turn, ["speaker", "scope", "kind", "text"])
        if (turn["speaker"], turn["scope"], turn["kind"]) != ("owner", "selected", "original"):
            continue
        body = label(turn["text"]).strip()
        n = len(body)
        lengths["1-8" if n <= 8 else "9-24" if n <= 24 else "25+"] += 1
        final = body[-1]
        stopping = (
            "question" if final in "?？" else
            "exclamation" if final in "!！" else
            "stop" if final in ".。…" else "other"
        )
        endings[stopping] += 1
    return {"private": True, "usable": sum(lengths.values()), "excluded": len(turns)-sum(lengths.values()),
            "codepoints": dict(lengths), "endings": dict(endings)}


def study(doc, *, topic, turn):
    """Look for counterexamples to one cue without reading or exporting chat text."""
    fields(doc, ["observations"])
    key(topic)
    need(turn in ("opening", "followup"), "Select a turn")
    obs = doc["observations"]
    need(type(obs) is list and len(obs) <= 100000, "Expected observations")
    pools = {"development": {}, "holdout": {}}
    assignments = {}
    totals = Counter()
    for ob in obs:
        fields(ob, ["speaker", "scope", "kind"], ["group", "split", "topic", "turn", "moves"])
        if (ob["speaker"], ob["scope"], ob["kind"]) != ("owner", "selected", "original"):
            continue
        group = key(ob.get("group"))
        part = ob.get("split")
        need(type(part) is str and part in pools, "Choose a split")
        need(assignments.setdefault(group, part) == part, "Keep each conversation in one split")
        need(ob.get("turn") in ("opening", "followup"), "Specify the exact turn")
        slot = (key(ob.get("topic")), ob["turn"])
        features = ids(ob.get("moves"))
        need(len(features) <= 4 and all(m in MOVES for m in features), "Check the observed moves")
        if slot != (topic, turn):
            continue
        totals[part] += 1
        # Collapse repeated labels within a conversation. An empty observation
        # means a checked reply with none of these moves, never a missing label.
        pools[part].setdefault(group, set()).add(frozenset(features))

    def tally(groups, feature):
        hit = mixed = absent = 0
        for options in groups.values():
            flags = {feature in moves for moves in options}
            if len(flags) > 1:
                mixed += 1
            elif True in flags:
                hit += 1
            else:
                absent += 1
        return {"observed": hit, "mixed": mixed, "absent": absent}

    # Freeze the list on the development side. Holdout-only tactics cannot
    # become candidates once the check is opened.
    observed = sorted({m for choices in pools["development"].values() for s in choices for m in s})
    return {"private": True, "purpose": "review_only",
            "ignored": len(obs) - sum(totals.values()),
            "groups": {name: len(rows) for name, rows in pools.items()},
            "moves": {m: {name: tally(rows, m) for name, rows in pools.items()} for m in observed}}


def _approval(work, entry, audience, channel, mode):
    return mark([work, entry, audience, channel, mode])


def _valid_quote(s):
    text = label(s)
    return (len(text) <= 240 and text.strip() == text and
            not any(unicodedata.category(c) in {"Cc", "Cf", "Zl", "Zp"} for c in text))


def _build(book):
    fields(book, ["work", "entries"])
    work = key(book["work"])
    stream = book["entries"]
    need(type(stream) is list and 0 < len(stream) <= 20000, "Check voice event count")
    seen, active = set(), {}
    for row in stream:
        fields(row, ["id", "topic", "turn", "source"],
               ["replaces", "withdraw", "for", "moves", "quote"])
        uid, topic = key(row["id"]), key(row["topic"])
        label(row["source"])
        need(uid not in seen, "Repeated voice event")
        seen.add(uid)
        turn = row["turn"]
        need(turn in ("opening", "followup"), "Specify the exact turn")
        k = (topic, turn)
        prior = active.get(k)
        if prior is None:
            need("replaces" not in row, "Unknown prior event")
        else:
            need(row.get("replaces") == prior["id"], "Use the latest event for this topic and turn")
        if "withdraw" in row:
            need(row["withdraw"] is True and prior and not prior.get("withdraw")
                 and not {"for", "moves", "quote"}.intersection(row), "Invalid withdrawal")
        else:
            ids(row.get("for"), True)
            moves = ids(row.get("moves"), True)
            need(len(moves) <= 4 and all(i in MOVES for i in moves), "Use up to four known moves")
            if "quote" in row:
                need(_valid_quote(row["quote"]), "Check reviewed quotation")
        active[k] = row
    return {k: v for k, v in active.items() if not v.get("withdraw")}


def _route(book, audience, topic, turn, channel, mode):
    need(channel in ("trial", "release") and mode in ("style", "quote"), "Check channel and use")
    key(audience)
    key(topic)
    row = _build(book).get((topic, key(turn)))
    if row and audience in row["for"] and (mode == "style" or "quote" in row):
        return row
    return None


def ticket(book, **route):
    """Private review fingerprint. Never grants permission by itself."""
    row = _route(book, **route)
    need(row, "Unavailable for this review")
    stamp = _approval(book["work"], row, route["audience"], route["channel"], route["mode"])
    return {"private": True, "id": row["id"], **route, "stamp": stamp}

def _grants(work, grants):
    fields(grants, ["work", "allow"])
    need(grants["work"] == work, "Check voice project")
    allow = grants["allow"]
    need(type(allow) is list and len(allow) <= 20000 and
         all(type(t) is str and re.fullmatch("[a-f0-9]{64}", t) for t in allow),
         "Check review fingerprints")
    return allow


def _line_review(ledger, *, event, actor, listener, channel):
    """Bind a reviewed fact and all its evidence to both sides of a disclosure."""
    key(event)
    need(key(actor) != key(listener), "Use independent speaker and listener roles")
    need(channel in ("trial", "release"), "Check channel")
    tree = index(ledger)
    events = tree[0]
    row = events.get(event)
    if not row or row["kind"] != "fact":
        return None
    for role in (actor, listener):
        current, unresolved = _visible(tree, role)
        if unresolved or current.get(row["key"]) != event:
            return None
    text = row["text"]
    if not _valid_quote(text):
        return None
    # The index requires dependencies earlier in source order. Hash only the
    # reachable support. A change elsewhere need not cancel an unrelated line.
    seen, todo = set(), [event]
    while todo:
        i = todo.pop()
        if i not in seen:
            seen.add(i)
            todo.extend(events[i].get("needs", []))
    stamp = mark(["reviewed-line-v1", ledger["work"], actor, listener, channel, event,
                  [events[i] for i in sorted(seen)]])
    return stamp, text


def line_ticket(ledger, **route):
    """For private review. This never authorizes use or returns the line."""
    reviewed = _line_review(ledger, **route)
    need(reviewed, "Unavailable for this review")
    return {"private": True, **route, "stamp": reviewed[0]}


def line(ledger, grants, **route):
    """Send this return value to the host only. Never insert model-authored text."""
    allow = _grants(ledger["work"], grants)
    if not allow:
        return NONE.copy()
    reviewed = _line_review(ledger, **route)
    if reviewed is None or reviewed[0] not in allow:
        return NONE.copy()
    return {"use": "line", "text": reviewed[1]}


def cue(book, grants, *, target, intent, language="en", **route):
    """Return one scoped suggestion, never an identity claim or a factual assertion."""
    allow = _grants(book["work"], grants)
    need(language in ("en", "zh"), "Use en or zh")
    if (target, intent) != ("owner", "social"):
        return NONE.copy()
    row = _route(book, **route)
    if not row:
        return NONE.copy()
    fingerprint = _approval(book["work"], row, route["audience"], route["channel"], route["mode"])
    if fingerprint not in allow:
        return NONE.copy()
    if route["mode"] == "quote":
        return {"use": "quote", "quote": row["quote"],
                "limit": "标明说话者，不能推断事实" if language == "zh" else
                         "Attribute the speaker. Infer no facts."}
    return {"use": "style",
            "moves": [MOVES[i][0 if language == "zh" else 1] for i in row["moves"]],
            "limit": "只借语气，不引原话、不冒充、不推断事实" if language == "zh" else
                     "Tone only. No quotes, impersonation or factual inferences."}


class Conversation:
    """One visitor, one cue per topic and turn. Recheck current local grants on every request."""

    def __init__(self, book_path, grants_path, *, work, audience, channel, language="en"):
        self._book = Path(book_path)
        self._grants = Path(grants_path)
        need(channel in ("trial", "release") and language in ("en", "zh"), "Check the channel")
        need(str(self._book) != "-" and str(self._grants) != "-", "Use current local files")
        self._work = key(work)
        self._audience = key(audience)
        self._channel = channel
        self._language = language
        self._used = set()
        self._closed = False
        self._lock = Lock()

    def close(self):
        """Stop this conversation, including subsequent requests with old grants."""
        with self._lock:
            self._closed = True
            self._used.clear()

    def next(self, *, topic, turn, target="unknown", intent="unknown", mode="style"):
        """Trusted labels only. No conversation history, examples or replies persist here."""
        with self._lock:
            return self._next(topic, turn, target, intent, mode)

    def _next(self, topic, turn, target, intent, mode):
        if self._closed or (target, intent) != ("owner", "social"):
            return NONE.copy()
        try:
            slot = (key(topic), key(turn))
            if slot in self._used or len(self._used) >= 20000:
                return NONE.copy()
            book = read(self._book)
            if book["work"] != self._work:
                return NONE.copy()
            response = cue(
                book, read(self._grants), target=target, intent=intent,
                language=self._language, audience=self._audience, channel=self._channel,
                mode=mode, topic=topic, turn=turn,
            )
        except (OSError, TypeError, KeyError, ValueError, RecursionError, OverflowError):
            return NONE.copy()
        if response["use"] != "none":
            self._used.add(slot)
        return response


def run(argv=None):
    cli = argparse.ArgumentParser(description=__doc__)
    ops = cli.add_subparsers(dest="op", required=True)
    inspect = ops.add_parser("survey", help="Count selected first-party writing privately")
    inspect.add_argument("turns", type=Path)
    compare = ops.add_parser("study", help="Check selected style labels across conversations")
    compare.add_argument("observations", type=Path)
    compare.add_argument("--topic", required=True)
    compare.add_argument("--turn", choices=("opening", "followup"), required=True)
    for op in ("line-ticket", "line"):
        p = ops.add_parser(op, help="Review or retrieve one preapproved factual line")
        p.add_argument("ledger", type=Path)
        p.add_argument("--event", required=True)
        p.add_argument("--actor", required=True)
        p.add_argument("--listener", required=True)
        p.add_argument("--channel", choices=("trial", "release"), required=True)
        if op == "line":
            p.add_argument("--grants", type=Path, required=True)
    for op in ("ticket", "cue"):
        p = ops.add_parser(op, help="Private review" if op == "ticket" else "Read one approved cue")
        p.add_argument("book", type=Path)
        p.add_argument("--topic", required=True)
        p.add_argument("--for", required=True, dest="audience")
        p.add_argument("--turn", required=True)
        p.add_argument("--mode", choices=("style", "quote"), default="style")
        p.add_argument("--channel", choices=("trial", "release"), required=True)
        if op == "cue":
            p.add_argument("--grants", type=Path, required=True)
            p.add_argument("--target", default="unknown")
            p.add_argument("--intent", default="unknown")
            p.add_argument("--language", choices=("zh", "en"), default="en")
    args = vars(cli.parse_args(argv))
    op = args.pop("op")
    if op == "survey":
        result = survey(read(args["turns"]))
    elif op in ("line-ticket", "line"):
        ledger = read(args.pop("ledger"))
        if op == "line-ticket":
            result = line_ticket(ledger, **args)
        else:
            result = line(ledger, read(args.pop("grants")), **args)
    elif op == "study":
        result = study(read(args.pop("observations")), **args)
    else:
        doc = read(args.pop("book"))
        if op == "ticket":
            result = ticket(doc, **args)
        else:
            result = cue(doc, read(args.pop("grants")), **args)
    sys.stdout.buffer.write(raw(result) + b"\n")


if __name__ == "__main__":
    try:
        run()
    except (OSError, TypeError, KeyError, ValueError, RecursionError, OverflowError):
        print("Check input, audience and review scope.", file=sys.stderr)
        sys.exit(2)
