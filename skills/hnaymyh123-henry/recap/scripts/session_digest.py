#!/usr/bin/env python3
"""session_digest.py: condense a project's Claude Code transcripts into a digest for recaps.

Reads ~/.claude/projects/<encoded project path>/*.jsonl (Claude Code's session transcripts)
and writes a markdown digest with:
  1. Absence detection: how long the user was away, and how long the AI kept working meanwhile
  2. An excerpt of the latest context-compaction summary (intent / pending / current work / next step)
  3. A decision ledger (all time): short replies such as "go with the recommendation" paired
     with the question the AI had asked
  4. A timeline for the time window: what the user said, the AI's conclusion for each turn,
     and the question the AI left for the user

Standard library only. By default the digest goes to the system temp folder and only its path
is printed, which avoids console encoding problems (for example GBK consoles on Windows).
Read that file afterwards.

Usage:
  python session_digest.py --project "C:/path/to/project"            # window = since the user last left
  python session_digest.py --project . --since 3d                   # the last 3 days
  python session_digest.py --project . --since all --out digest.md  # the full history
  python session_digest.py --project . --until 2026-11-25T12:54:00Z # replay: ignore anything later
  python session_digest.py --list-projects                          # recently active projects
"""
import argparse
import json
import os
import re
import sys
import tempfile
from dataclasses import dataclass, field
from datetime import datetime, timedelta
from pathlib import Path

PROJECTS_ROOT = Path.home() / ".claude" / "projects"

SYS_RE = re.compile(r"<system-reminder>.*?</system-reminder>", re.S)
PASTE_TAG_RE = re.compile(r"</?pasted_content[^>]*>")
CMD_NAME_RE = re.compile(r"<command-name>(.*?)</command-name>", re.S)
CMD_ARGS_RE = re.compile(r"<command-args>(.*?)</command-args>", re.S)
TASK_STATUS_RE = re.compile(r"<status>(.*?)</status>", re.S)
TASK_SUMMARY_RE = re.compile(r"<summary>(.*?)</summary>", re.S)
# Fixed boilerplate at the end of compaction summaries; useless for a recap
COMPACT_BOILERPLATE = "If you need specific details from before compaction"
# Plain "continue" replies carry no decision, so they stay out of the ledger
CONTINUE_RE = re.compile(
    r"^(继续|继续任务|接着做|接着|好，?接着\S{0,2}|go on|continue|try again|keep going)[。.!！]?$", re.I
)
# Words suggesting the user is stating a direction or correcting course (Chinese and English).
# Long messages that match get a star in the ledger.
DIRECTION_RE = re.compile(
    r"不合理|不对|不太一样|应该|不要|别再|改成|改为|我觉得|我想|目标|主线|方向|重点|必须|优先|先别|不需要"
    r"|\bshould(n't)?\b|\binstead\b|\bdon't\b|not right|\bI think\b|\bI want\b|\bthe goal\b"
    r"|main line|\bdirection\b|\bpriority\b|\bmust\b",
    re.I,
)
# Sections of a compaction summary worth keeping (Claude Code uses English headings)
SECTION_KEYS = ("primary request", "pending", "current work", "next step")


@dataclass
class Turn:
    """One turn = one message from the user (or another session, or a background event)
    plus everything the AI did after it."""
    ts: datetime
    session: str
    kind: str                 # human / peer (relayed by another session) / command / event (background)
    text: str
    last_ts: datetime = None  # the AI's last activity in this turn
    final: str = ""           # the AI's last text in this turn
    recap: str = ""           # the recap field of this turn's wrap-up (the most compact conclusion)
    ask: str = ""             # the question the AI left for the user at the end of this turn
    options: list = field(default_factory=list)  # the buttons offered with that question
    choices: list = field(default_factory=list)  # AskUserQuestion: (question, the user's answer, time answered)
    notes: list = field(default_factory=list)    # the AI's latest texts in this turn: (time, text)
    tools: int = 0


def parse_time(ts):
    """ISO timestamp -> datetime in the local time zone. Input without a zone is read as local time."""
    dt = datetime.fromisoformat(ts.strip().replace("Z", "+00:00"))
    return dt.astimezone()


def fmt(dt):
    return dt.strftime("%m-%d %H:%M")


def hours(delta):
    return max(delta.total_seconds() / 3600, 0)


def cut(text, n):
    return text if len(text) <= n else text[: n - 1] + "…"


def clean(text):
    text = SYS_RE.sub("", text)
    text = PASTE_TAG_RE.sub("", text)
    return re.sub(r"\s+", " ", text).strip()


def text_of(content):
    if isinstance(content, str):
        return content
    return "\n".join(
        b.get("text", "") for b in content or [] if isinstance(b, dict) and b.get("type") == "text"
    )


def has_tool_result(content):
    return isinstance(content, list) and any(
        isinstance(b, dict) and b.get("type") == "tool_result" for b in content
    )


def encode_project(path):
    """Claude Code's folder naming: every non-alphanumeric character in the path becomes '-'."""
    return re.sub(r"[^A-Za-z0-9]", "-", str(path))


def find_transcript_dir(project):
    direct = PROJECTS_ROOT / encode_project(project)
    if direct.is_dir():
        return direct
    # Fallback: look for a folder whose first records carry this project path as "cwd"
    target = os.path.normcase(os.path.abspath(project))
    for cand in PROJECTS_ROOT.iterdir() if PROJECTS_ROOT.is_dir() else []:
        for f in list(cand.glob("*.jsonl"))[:3]:
            with f.open(encoding="utf-8", errors="replace") as fh:
                for _, line in zip(range(40), fh):
                    m = re.search(r'"cwd":"((?:[^"\\]|\\.)*)"', line)
                    if m and os.path.normcase(json.loads('"%s"' % m.group(1))) == target:
                        return cand
    return None


def wanted(line):
    """Cheap pre-filter: parse only lines that may matter, and skip the bulky tool-result lines."""
    if '"type":"assistant"' in line:
        return True
    if '"type":"user"' in line:
        # Among tool results, only AskUserQuestion answers (they carry "answers") are useful
        return '"tool_use_id"' not in line or '"answers":' in line
    return False


def classify_prompt(text, kind):
    """Classify a user-side message and tidy slash commands. Returns (kind, text), or None to skip."""
    if kind == "peer":
        return "peer", text
    if kind != "human":
        # Background-task notifications: keep only the status and the one-line summary
        status, summary = TASK_STATUS_RE.search(text), TASK_SUMMARY_RE.search(text)
        if status or summary:
            text = "background task" + (f" ({status.group(1).strip()})" if status else "")
            text += ": " + (summary.group(1).strip() if summary else "")
        return "event", text
    if text.startswith("[Request interrupted"):
        return "command", "(interrupted the AI)"
    if text.startswith("<local-command"):
        return None
    name = CMD_NAME_RE.search(text)
    if name:
        args = CMD_ARGS_RE.search(text)
        args = clean(args.group(1)) if args else ""
        shown = f"{name.group(1).strip()} {args}".strip()
        # A slash command with a long argument (e.g. /some-skill <a whole request>) is a real request
        return ("human" if len(args) > 20 else "command"), shown
    return "human", text


def read_transcript(path, until):
    turns, compacts = [], []
    cur = None
    has_origin = False  # newer transcripts mark user messages with an "origin" field; older ones don't
    with path.open(encoding="utf-8", errors="replace") as fh:
        for line in fh:
            if not wanted(line):
                continue
            try:
                o = json.loads(line)
            except ValueError:
                continue
            if o.get("isSidechain") or not o.get("timestamp"):
                continue  # a subagent's internal conversation doesn't count
            ts = parse_time(o["timestamp"])
            if until and ts > until:
                continue
            content = (o.get("message") or {}).get("content")

            if o.get("type") == "assistant":
                # Placeholders inserted by the app (API errors, "No response requested.") aren't AI work
                synthetic = (o.get("message") or {}).get("model") == "<synthetic>"
                if cur is None or synthetic or o.get("isApiErrorMessage"):
                    continue
                cur.last_ts = ts
                for b in content if isinstance(content, list) else []:
                    if not isinstance(b, dict):
                        continue
                    if b.get("type") == "text" and b.get("text", "").strip():
                        cur.final = b["text"]
                        cur.notes = (cur.notes + [(ts, b["text"])])[-3:]
                    elif b.get("type") == "tool_use":
                        cur.tools += 1
                        inp = b.get("input") or {}
                        # The desktop app's per-turn wrap-up: recap is the conclusion,
                        # ask/actions are the question and buttons left for the user
                        if b.get("name") == "mcp__ccd_turn__wrap_up":
                            cur.recap = inp.get("recap") or cur.recap
                            cur.ask = inp.get("ask") or ""
                            cur.options = [
                                a.get("label") or a.get("action") or ""
                                for a in inp.get("actions") or []
                                if isinstance(a, dict)
                            ]
                continue

            # Everything below is a "user" line
            if o.get("isCompactSummary"):
                compacts.append((ts, SYS_RE.sub("", text_of(content))))
                continue
            if o.get("isMeta"):
                continue
            result = o.get("toolUseResult")
            if isinstance(result, dict) and isinstance(result.get("answers"), dict):
                if cur is not None:
                    for q, a in result["answers"].items():
                        a = clean(str(a))
                        if a.startswith("[User did not answer"):
                            a = "(no option chosen; the user replied with a message instead, see the next entry)"
                        cur.choices.append((clean(q), a, ts))
                continue
            if has_tool_result(content):
                continue
            origin = o.get("origin")
            if isinstance(origin, dict):
                has_origin = True
                kind = origin.get("kind") or "event"
            elif has_origin:
                continue  # in newer transcripts, a user line without "origin" wasn't typed by a person
            else:
                kind = "human"
            text = clean(text_of(content))
            if not text:
                continue
            got = classify_prompt(text, kind)
            if got is None:
                continue
            cur = Turn(ts=ts, session=path.stem, kind=got[0], text=got[1], last_ts=ts)
            turns.append(cur)
    return turns, compacts


def load(tdir, until):
    turns, compacts, sessions, seen = [], [], [], set()
    for f in sorted(tdir.glob("*.jsonl")):
        t, c = read_transcript(f, until)
        humans = [x for x in t if x.kind == "human"]
        if humans:
            sessions.append((f.stem[:8], len(humans), humans[0].ts, humans[-1].ts))
        compacts.extend(c)
        for x in t:
            # Forked sessions copy the earlier history, so dedupe by time + text
            key = (x.ts.isoformat(timespec="seconds"), x.text[:80])
            if key not in seen:
                seen.add(key)
                turns.append(x)
    turns.sort(key=lambda x: x.ts)
    compacts.sort(key=lambda x: x[0])
    return turns, compacts, sessions


def find_absence(turns, gap):
    """Find the latest absence of at least `gap`. Returns (last turn before it, first turn after it,
    the AI's last activity in between)."""
    idx = [i for i, t in enumerate(turns) if t.kind in ("human", "peer", "command")]
    for a, b in zip(reversed(idx[:-1]), reversed(idx[1:])):
        if turns[b].ts - turns[a].ts >= gap:
            # Count only turns where the AI actually did something; empty background events don't count
            worked = [t.last_ts for t in turns[a:b] if t.last_ts and (t.final or t.tools)]
            return turns[a], turns[b], max(worked) if worked else turns[a].ts
    return None


def resolve_since(spec, turns, absence, now):
    if spec == "all":
        return None
    m = re.fullmatch(r"(\d+(?:\.\d+)?)([hd])", spec)
    if m:
        n = float(m.group(1))
        return now - (timedelta(hours=n) if m.group(2) == "h" else timedelta(days=n))
    if spec == "auto":
        if absence:
            return absence[0].ts
        present = [t for t in turns if t.kind in ("human", "peer", "command")]
        return present[0].ts if present else None
    return parse_time(spec)


def ask_of(turn):
    """What the AI asked the user at the end of this turn. Older transcripts without a wrap-up
    fall back to the question lines at the end of the AI's last text."""
    if turn.ask:
        opts = [o for o in turn.options if o]
        return turn.ask + (f" [{' / '.join(opts)}]" if opts else "")
    text = turn.final.strip()
    if not clean(text).endswith(("？", "?")):
        return ""
    # Without a wrap-up, the AI often lists several questions at the end; keep each question's opening
    lines = [clean(line) for line in text.splitlines() if line.strip()]
    asked = [line for line in lines[-6:] if "？" in line or "?" in line]
    return cut(" ".join(asked[-4:]), 300)


def compact_excerpt(text, per_section=1500):
    text = text.split(COMPACT_BOILERPLATE)[0]
    parts = re.split(r"\n(?=#{1,3}\s)", text)
    keep = [
        cut(p.strip(), per_section)
        for p in parts
        if any(k in p.strip().split("\n", 1)[0].lower() for k in SECTION_KEYS)
    ]
    return "\n\n".join(keep) if keep else cut(text.strip(), per_section * 2)


def ledger_lines(turns, limit):
    lines, previous_turns = [], {}
    for t in turns:
        prev = previous_turns.get(t.session)
        previous_turns[t.session] = t
        if t.kind in ("human", "peer") and not CONTINUE_RE.match(t.text):
            who = "you" if t.kind == "human" else "relayed by another session"
            asked = ask_of(prev) if prev else ""
            # Directions and corrections in long replies are what recaps lose most easily:
            # star them and keep more of the text
            star = "⭐ direction " if len(t.text) >= 30 and DIRECTION_RE.search(t.text) else ""
            n = 240 if star else 130
            if asked:
                lines.append(f"- {fmt(t.ts)} · AI asked: {cut(asked, 260)} → {star}{who}: {cut(t.text, n)}")
            else:
                lines.append(f"- {fmt(t.ts)} · {star}{who}: {cut(t.text, n)}")
        for q, a, answered in t.choices:
            lines.append(f"- {fmt(answered)} · multiple choice: {cut(q, 110)} → you: {cut(a, 100)}")
    return lines[-limit:]


def timeline_lines(turns, since, max_ai):
    out, previous_turns = [], {}
    for t in turns:
        prev = previous_turns.get(t.session)
        previous_turns[t.session] = t
        if since and t.ts < since:
            continue
        if t.kind == "command":
            out.append(f"- {fmt(t.ts)} · {t.text}")
        else:
            label = {"human": "you", "peer": "another session", "event": "background event"}.get(t.kind, t.kind)
            out.append(f"\n### {fmt(t.ts)} · {label}: {cut(t.text, 300)}")
            asked = ask_of(prev) if prev else ""
            if t.kind != "event" and asked and len(t.text) <= 30:
                out.append(f"- In reply to: {cut(asked, 260)}")
            for q, a, answered in t.choices:
                out.append(f"- Multiple choice (answered {fmt(answered)}): {cut(q, 150)} → you chose: {cut(a, 120)}")
        if t.kind != "command":
            conclusion = t.recap or clean(t.final)
            if conclusion:
                end = fmt(t.last_ts) if t.last_ts else fmt(t.ts)
                out.append(f"- AI this turn ({t.tools} tool calls, until {end}): {cut(conclusion, max_ai)}")
            # When the user asked something substantial, the opening of the AI's answer is usually
            # its conclusion, so keep a little more of it
            if t.recap and t.final and len(t.text) >= 30:
                out.append(f"- AI's answer opens with: {cut(clean(t.final), 300)}")
        if t.ask:
            out.append(f"- AI's question to you: {cut(ask_of(t), 160)}")
        # The last turn may still be running: its conclusion can lag behind, so add the latest notes
        if t is turns[-1] and t.notes:
            out.append("- Latest progress (this turn may still be running):")
            for when, note in t.notes:
                out.append(f"  - {fmt(when)} {cut(clean(note), 240)}")
    return out


def list_projects(limit=10):
    """List recently active projects (by transcript modification time), reading each project's path
    from its transcript."""
    skip = ("scratch-workspaces", "\\AppData\\Local\\Temp", "\\.claude\\")  # scratch folders and scheduled jobs
    rows = []
    for d in PROJECTS_ROOT.iterdir() if PROJECTS_ROOT.is_dir() else []:
        files = list(d.glob("*.jsonl"))
        if not files:
            continue
        latest = max(files, key=lambda f: f.stat().st_mtime)
        cwd = None
        with latest.open(encoding="utf-8", errors="replace") as fh:
            for _, line in zip(range(40), fh):
                m = re.search(r'"cwd":"((?:[^"\\]|\\.)*)"', line)
                if m:
                    cwd = json.loads('"%s"' % m.group(1))
                    break
        if cwd and not any(s in cwd for s in skip):
            rows.append((latest.stat().st_mtime, cwd))
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")  # print non-ASCII paths as UTF-8
    for mtime, cwd in sorted(rows, reverse=True)[:limit]:
        print(f"{datetime.fromtimestamp(mtime).strftime('%m-%d %H:%M')}  {cwd}")


def build(args):
    project = os.path.abspath(args.project)
    tdir = Path(args.transcripts_dir) if args.transcripts_dir else find_transcript_dir(project)
    if not tdir or not tdir.is_dir():
        sys.exit(f"No transcripts found for this project: {project} (looked in {PROJECTS_ROOT})")
    until = parse_time(args.until) if args.until else None
    now = until or datetime.now().astimezone()
    turns, compacts, sessions = load(tdir, until)
    if not turns:
        sys.exit(f"No usable messages in the transcripts: {tdir}")

    absence = find_absence(turns, timedelta(hours=args.gap_hours))
    since = resolve_since(args.since, turns, absence, now)

    head = [f"# Session digest: {Path(project).name}", "", f"- Project path: {project}"]
    head.append(
        "- Transcripts: "
        + "; ".join(f"{s} ({n} messages from you, {fmt(a)} → {fmt(b)})" for s, n, a, b in sessions)
    )
    head.append(f"- As of: {fmt(now)} (local time)" + (", replay mode" if until else ""))
    if absence:
        left, back, last = absence
        head.append(
            f"- Absence: you last spoke at {fmt(left.ts)} and came back at {fmt(back.ts)}, "
            f"about {hours(back.ts - left.ts):.0f} hours away; meanwhile the AI kept working until {fmt(last)}"
        )
    else:
        head.append(f"- Absence: no gap of {args.gap_hours:g} hours or more")
    # When the user was last here: typed messages, slash commands and multiple-choice answers all count
    seen = [t.ts for t in turns if t.kind in ("human", "command")]
    seen += [answered for t in turns for _, _, answered in t.choices]
    worked = [t.last_ts for t in turns if t.last_ts and (t.final or t.tools)]
    if seen:
        head.append(
            f"- You were last in this project at {fmt(max(seen))}; "
            f"last AI activity: {fmt(max(worked)) if worked else 'none'}"
        )
    head.append(f"- Timeline covers: {fmt(since) if since else 'all history'} → {fmt(now)}")
    if compacts:
        head.append(f"- Context compactions: {len(compacts)}, latest at {fmt(compacts[-1][0])}")

    body = []
    if compacts:
        body += [
            "",
            f"## Latest context-compaction summary ({fmt(compacts[-1][0])}, excerpt)",
            "The AI's summary of the whole session at the moment of compaction; use it as background. "
            "What happened afterwards is in the timeline below.",
            "",
            compact_excerpt(compacts[-1][1]),
        ]
    body += [
        "",
        "## Decision ledger (all time, chronological)",
        "Short replies are paired with the question the AI asked; ⭐ direction = the user stating a direction "
        "or correcting course.",
        "",
    ]
    body += ledger_lines(turns, args.ledger_max)
    body += ["", f"## Timeline ({fmt(since) if since else 'all'} → {fmt(now)})"]
    body += timeline_lines(turns, since, args.max_ai)
    return "\n".join(head + body) + "\n", tdir


def main():
    ap = argparse.ArgumentParser(description="Condense a project's Claude Code transcripts into a recap digest")
    ap.add_argument("--project", default=os.getcwd(), help="project folder (default: the current folder)")
    ap.add_argument("--since", default="auto",
                    help="auto (default: since the user last left) | all | 36h | 3d | an ISO time")
    ap.add_argument("--until", help="ISO time; ignore records after it (for replay tests)")
    ap.add_argument("--gap-hours", type=float, default=4.0, help="how long a gap counts as leaving (default 4)")
    ap.add_argument("--max-ai", type=int, default=500, help="max characters kept from each AI conclusion")
    ap.add_argument("--ledger-max", type=int, default=80, help="max ledger entries (keeps the latest)")
    ap.add_argument("--transcripts-dir", help="transcript folder, if it can't be found automatically")
    ap.add_argument("--out", help="output file; '-' prints to the console; default: the system temp folder")
    ap.add_argument("--list-projects", action="store_true",
                    help="list recently active projects (use when you don't know which project to recap)")
    args = ap.parse_args()

    if args.list_projects:
        list_projects()
        return
    text, tdir = build(args)
    if args.out == "-":
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        print(text)
        return
    out = Path(args.out) if args.out else Path(tempfile.gettempdir()) / f"recap_digest_{tdir.name[-40:]}.md"
    out.write_text(text, encoding="utf-8")
    print(f"digest written: {out} ({len(text)} chars)")


if __name__ == "__main__":
    main()
