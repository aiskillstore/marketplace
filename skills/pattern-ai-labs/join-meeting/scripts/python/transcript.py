#!/usr/bin/env python3
"""Readable transcript from the events file of a bridge (--output). Optional: run it when you need it,
after the call or while it is still on.

    python transcript.py meeting-events.jsonl                          (on the screen)
    python transcript.py meeting-events.jsonl --output meeting.txt     (into a new file)

Options: --format text|markdown, --bot-name Juno.

The events file is only read, never changed, and an existing file is never overwritten."""

import argparse
import json
import re
import sys

NO_BOT_WORDS = ("The bot also spoke, but its words are not in this file (written before version 1.1.31 "
                "of the skill).")
SPEECH_FAILED = "The bot's voice failed at least once: some of its sentences may not have been heard."
EMPTY = "(nothing was said in this file)"
TIME = re.compile(r"^(\d{4}-\d\d-\d\d)T(\d\d:\d\d:\d\d)")


def clean(value) -> str:
    """One line of text, whatever is inside."""
    if not isinstance(value, str):
        return ""
    value = value.encode("utf-16", "surrogatepass").decode("utf-16", "replace")
    return re.sub(r"[ \t\r\n]+", " ", value).strip(" ")


def speaker_of(event: dict) -> str:
    who = event.get("speaker")
    if isinstance(who, dict):
        who = who.get("name") or who.get("id")
    return clean(who) or "Unknown"


def mark_interrupted(said: list, event: dict):
    """tts.interrupted (visual bridges) lists the sentences people heard (played) and did not hear in
    full (not_played): the first of those was cut, everything after it was never spoken."""
    played, missed = ([clean(s) for s in event.get(k) or []] for k in ("played", "not_played"))
    texts = [line["text"] for line in said]
    for wanted, first_missed in ((played + missed, len(played)), (missed, 0)):
        for i in range(len(texts) - len(wanted), -1, -1) if wanted else ():
            if texts[i:i + len(wanted)] == wanted:
                for n, line in enumerate(said[i + first_missed:]):
                    line["mark"] = " (cut off)" if n == 0 and missed else " (not spoken)"
                return


def calls_of(events: list, bot_name: str) -> list:
    """The conversation of each call in the file (a file can hold several calls)."""
    calls = []
    call = None
    for event in events:
        name = event.get("event") or event.get("type")
        if call is None or name == "call.created":
            call = {"id": clean(event.get("call_id")) if name == "call.created" else "", "lines": [], "said": [],
                    "chats": [], "bot": bot_name or clean(event.get("bot_name")) or "Bot",
                    "spoke": False, "words": False, "failed": False}
            calls.append(call)

        def add(who, text, chat=False):
            line = {"who": who, "text": clean(text), "chat": chat, "mark": "", "time": event.get("timestamp")}
            if line["text"]:
                call["lines"].append(line)
            return line

        if name in ("user.message", "transcript.final"):
            add(speaker_of(event), event.get("text"))
        elif name == "voice.text":
            call["words"] = True
            add(call["bot"], event.get("text"))
        elif name == "bot.said":
            call["words"] = True
            call["said"].append(add(call["bot"], event.get("text")))
        elif name in ("chat.received", "chat.message"):
            add(clean(event.get("sender")) or "Unknown", event.get("message"), chat=True)
        elif name == "bot.chat":
            call["chats"].append(add(call["bot"], event.get("message"), chat=True))
        elif name == "chat.failed":
            for line in call["chats"]:
                if line["text"] == clean(event.get("message")) and not line["mark"]:
                    line["mark"] = ", maybe not posted" if event.get("reason") == "not_confirmed" else ", not posted"
                    break
        elif name == "tts.interrupted":
            mark_interrupted(call["said"], event)
            call["said"] = []
        elif name == "tts.done":
            call["spoke"] = True
        elif name == "tts.error" and event.get("reason") != "not_in_realtime":
            call["failed"] = True
    return calls


def render(events: list, markdown: bool = False, bot_name: str = "") -> str:
    out = ["# Meeting transcript", ""] if markdown else []
    calls = [c for c in calls_of(events, bot_name) if c["lines"]]
    for call in calls:
        times = [TIME.match(line["time"]) if isinstance(line["time"], str) else None for line in call["lines"]]
        day = next((t.group(1) for t in times if t), "")
        title = "Call" + (f" {call['id']}" if call["id"] else "") + (f", {day}, times in UTC" if day else "")
        out += [f"## {title}", ""] if markdown else [title]
        notes = [NO_BOT_WORDS] if call["spoke"] and not call["words"] else []
        notes += [SPEECH_FAILED] if call["failed"] else []
        for note in notes:
            out += [f"_{note}_", ""] if markdown else [f"Note: {note}"]
        for line, time in zip(call["lines"], times):
            clock = time.group(2) if time else ""
            chat = f" (chat{line['mark']})" if line["chat"] else ""
            after = "" if line["chat"] else line["mark"]
            if markdown:
                out.append(f"- **{line['who']}**{chat}{' ' + clock if clock else ''}: {line['text']}{after}")
            else:
                out.append(f"{clock + ' ' if clock else ''}{line['who']}{chat}: {line['text']}{after}")
        out.append("")
    if not calls:
        out += [EMPTY, ""]
    return "\n".join(out[:-1]) + "\n"


def stop(message: str):
    print(f"transcript.py: {message}", file=sys.stderr)
    sys.exit(1)


def main():
    for stream in (sys.stdout, sys.stderr):  # Windows: a pipe is cp1252 there, which can't hold every name
        try:
            stream.reconfigure(encoding="utf-8", errors="replace", newline="\n")
        except (AttributeError, ValueError, OSError):
            pass
    parser = argparse.ArgumentParser(description="Readable transcript from the events file of a bridge (--output). "
                                                 "The events file is never changed.")
    parser.add_argument("events", help="the file a bridge wrote with --output")
    parser.add_argument("--format", choices=("text", "markdown"), default="text")
    parser.add_argument("--output", default="", help="write into this new file (an existing file is never overwritten)")
    parser.add_argument("--bot-name", default="", help="the bot's name in the transcript (default: Bot)")
    args = parser.parse_args()

    try:
        with open(args.events, "rb") as f:
            raw = f.read().decode("utf-8-sig", "replace")
    except OSError as e:
        stop(f"can't read {args.events}: {e.strerror}")
    events, broken = [], 0
    for line in raw.split("\n"):
        if not line.strip():
            continue
        try:
            event = json.loads(line)
        except ValueError:
            broken += 1
            continue
        if isinstance(event, dict):
            events.append(event)
    if broken:
        print(f"transcript.py: {broken} unreadable line(s) skipped", file=sys.stderr)

    text = render(events, args.format == "markdown", clean(args.bot_name))
    if not args.output:
        sys.stdout.write(text)
        return
    try:
        with open(args.output, "x", encoding="utf-8", newline="\n") as f:  # "x": only a new file
            f.write(text)
    except FileExistsError:
        stop(f"{args.output} already exists and is never overwritten. Choose a new file name.")
    except OSError as e:
        stop(f"can't write {args.output}: {e.strerror}")


if __name__ == "__main__":
    main()
