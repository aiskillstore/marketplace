"""The conversation in the --output file (who said what and when, in all three voice strategies) and the
readable transcript made from it. Real bridges against the fake server of test_reconnect.py.

Run: python3 -m pytest -q tests/test_transcript.py   (Node parts need scripts/node/node_modules)"""

import asyncio
import json
import os
import re
import shutil
import subprocess
import sys

import pytest

import test_reconnect as T
from test_reconnect import SCRIPTS, until

TIME = re.compile(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z")
PYTHON = [sys.executable, str(SCRIPTS / "python" / "transcript.py")]
BOTH = [pytest.param(PYTHON, id="transcript.py"),
        pytest.param(["node", str(SCRIPTS / "node" / "transcript.js")], id="transcript.js",
                     marks=pytest.mark.skipif(not shutil.which("node"), reason="node not installed"))]


def final(text, second):
    return {"event": "transcript.final", "text": text, "speaker": {"name": "Dana"},
            "timestamp": f"2026-12-22T10:00:{second:02}.123456Z"}


def lines(path):
    return [json.loads(l) for l in path.read_text(encoding="utf-8").splitlines()] if path.exists() else []


def of(events, *names):
    return [e for e in events if e["event"] in names]


# ── the bridges ──

@pytest.mark.parametrize("cmd", T.BRIDGES)
def test_direct_the_file_has_the_bots_sentences_when_they_are_really_sent(cmd, tmp_path):
    out = tmp_path / "events.jsonl"

    async def body(srv, bridge):
        await srv.ws.send_json(final("Hello", 1))
        await srv.ws.send_json(final("Juno, can you hear me?", 3))
        await asyncio.sleep(0.2)
        await bridge.send(command="tts.speak", text="Yes. I hear you.")
        await asyncio.sleep(0.5)
        assert not of(lines(out), "bot.said")  # Dana may go on talking: it waits
        await until(lambda: len(of(lines(out), "bot.said")) == 2, "two sentences", bridge)
        await until(lambda: [c["text"] for c in srv.commands if c["type"] == "tts.speak"] == ["Yes.", "I hear you."],
                    "the server to read both", bridge)
        await bridge.send(command="send_chat", message="a link")
        await srv.ws.send_json({"event": "chat.message", "sender": "Dana", "message": "thanks", "timestamp": "10:04 AM"})
        await until(lambda: of(bridge.events, "chat.received"), "the chat", bridge)
        await until(lambda: of(lines(out), "bot.chat"), "our chat", bridge)

        talk = of(lines(out), "user.message", "bot.said", "bot.chat", "chat.received")
        assert all(TIME.fullmatch(e["timestamp"]) for e in talk)
        assert of(talk, "user.message") == [{"event": "user.message", "speaker": "Dana",
                                             "text": "Hello Juno, can you hear me?", "timestamp": "2026-12-22T10:00:01.123Z"}]
        assert [e["text"] for e in of(talk, "bot.said")] == ["Yes.", "I hear you."]
        assert [e["message"] for e in of(talk, "bot.chat")] == ["a link"]
        # stdout: nothing new, and no times (they cost the agent tokens)
        assert not of(bridge.events, "bot.said", "bot.chat")
        assert of(bridge.events, "user.message", "chat.received") == [
            {"event": "user.message", "speaker": "Dana", "text": "Hello Juno, can you hear me?"},
            {"event": "chat.received", "sender": "Dana", "message": "thanks"}]
    T.scenario([*cmd, "--output", str(out), "--voice-strategy", "direct"], body)


@pytest.mark.parametrize("cmd", T.BRIDGES)
def test_direct_a_sentence_that_was_not_sent_is_not_in_the_file(cmd, tmp_path):
    out = tmp_path / "events.jsonl"

    async def body(srv, bridge):
        await srv.offline()
        await bridge.send(command="tts.speak", text="Nobody hears this.")
        await bridge.send(command="send_chat", message="nor reads this")
        await until(lambda: bridge.err.count("dropped command after 3 failures") == 2, "both given up", bridge)
        assert not of(lines(out), "bot.said", "bot.chat")
    T.scenario([*cmd, "--output", str(out), "--voice-strategy", "direct"], body)


@pytest.mark.parametrize("strategy", ["collaborative", "realtime"])
@pytest.mark.parametrize("cmd", T.BRIDGES)
def test_other_strategies_have_times_and_the_bots_chat(cmd, strategy, tmp_path):
    out = tmp_path / "events.jsonl"

    async def body(srv, bridge):
        await srv.ws.send_json(final("Hi", 1))
        await until(lambda: of(lines(out), "user.message"), "Dana's line", bridge)
        await srv.ws.send_json({"event": "voice.text", "text": "Hi Dana."})
        await bridge.send(command="send_chat", message="a link")
        await until(lambda: len(of(lines(out), "voice.text", "bot.chat")) == 2, "the bot's lines", bridge)
        talk = of(lines(out), "user.message", "voice.text", "bot.chat")
        assert all(TIME.fullmatch(e["timestamp"]) for e in talk)
        assert not of(lines(out), "bot.said") and not of(bridge.events, "bot.chat")
        assert not any("timestamp" in e for e in bridge.events)
    T.scenario([*cmd, "--output", str(out), "--voice-strategy", strategy], body)


# ── the readable transcript ──

def t(second):
    return f"2026-12-22T10:00:{second:02}.000Z"


CALL = [
    {"event": "call.created", "call_id": "call-1", "status": "bot_joining"},
    {"event": "user.message", "speaker": "山田", "text": "Hi  there\nJuno\u2028ok", "timestamp": t(1)},
    {"event": "bot.said", "text": "One.", "timestamp": t(2)},
    {"event": "bot.said", "text": "Two.", "timestamp": t(2)},
    {"event": "bot.said", "text": "One.", "timestamp": t(2)},
    {"event": "bot.said", "text": "Three.", "timestamp": t(3)},
    {"event": "bot.said", "text": "Four.", "timestamp": t(3)},
    {"event": "tts.interrupted", "reason": "user_speaking", "played": ["Two."], "not_played": ["One.", "Three."]},
    {"event": "bot.chat", "message": "link", "timestamp": t(4)},
    {"event": "bot.chat", "message": "link", "timestamp": t(5)},
    {"event": "chat.failed", "message": "link", "reason": "left"},
    {"event": "bot.chat", "message": "maybe", "timestamp": t(6)},
    {"event": "chat.failed", "message": "maybe", "reason": "not_confirmed"},
    {"event": "chat.received", "sender": "Dana", "message": "got it", "timestamp": t(7)},
    {"event": "tts.done"},
    {"event": "call.ended", "reason": "left"},
    {"event": "call.created", "call_id": "call-2", "status": "bot_joining"},
    {"event": "user.message", "speaker": "Dana", "text": "Second call"},
    {"event": "voice.text", "text": "Yes."},
]
TEXT = """Call call-1, 2026-12-22, times in UTC
10:00:01 山田: Hi there Juno\u2028ok
10:00:02 Juno: One.
10:00:02 Juno: Two.
10:00:02 Juno: One. (cut off)
10:00:03 Juno: Three. (not spoken)
10:00:03 Juno: Four. (not spoken)
10:00:04 Juno (chat, not posted): link
10:00:05 Juno (chat): link
10:00:06 Juno (chat, maybe not posted): maybe
10:00:07 Dana (chat): got it

Call call-2
Dana: Second call
Juno: Yes.
"""


def write(tmp_path, events=CALL, extra="", name="events.jsonl"):
    path = tmp_path / name
    # ensure_ascii=False like the Node bridges: U+2028 inside a line must not split it
    path.write_text("\n".join(json.dumps(e, ensure_ascii=False) for e in events) + "\n" + extra, encoding="utf-8")
    return path


def run(cmd, *args, **env):
    return subprocess.run([*cmd, *map(str, args)], capture_output=True, timeout=30, env={**os.environ, **env})


@pytest.mark.parametrize("cmd", BOTH)
def test_transcript_goes_into_a_new_file_and_the_events_file_stays(cmd, tmp_path):
    events = write(tmp_path, extra='{"event": "user.mes')  # the call is still being written
    before = events.read_bytes()
    r = run(cmd, events, "--bot-name", "Juno", "--output", tmp_path / "new.txt")
    assert r.returncode == 0 and r.stdout == b"" and b"1 unreadable" in r.stderr, r.stderr
    assert (tmp_path / "new.txt").read_bytes().decode() == TEXT
    assert run(cmd, events, "--bot-name", "Juno").stdout.decode() == TEXT
    for target in (events, tmp_path / "new.txt"):  # never overwrites, least of all the events file
        old = target.read_bytes()
        r = run(cmd, events, "--output", target)
        assert r.returncode == 1 and b"already exists" in r.stderr and target.read_bytes() == old
    assert events.read_bytes() == before


@pytest.mark.parametrize("cmd", BOTH)
def test_transcript_markdown(cmd, tmp_path):
    text = run(cmd, write(tmp_path), "--format", "markdown").stdout.decode()
    assert text.startswith("# Meeting transcript\n\n## Call call-1, 2026-12-22, times in UTC\n\n- **山田** 10:00:01: Hi there")
    assert "- **Bot** 10:00:02: One. (cut off)\n" in text and "- **Bot** (chat, not posted) 10:00:04: link\n" in text
    assert text.endswith("\n\n## Call call-2\n\n- **Dana**: Second call\n- **Bot**: Yes.\n")


@pytest.mark.parametrize("cmd", BOTH)
def test_transcript_says_what_it_does_not_know(cmd, tmp_path):
    old = [CALL[0], CALL[1], {"event": "tts.done"}, {"event": "tts.error", "reason": "tts_unavailable"}]
    text = run(cmd, write(tmp_path, old)).stdout.decode()
    assert "Note: The bot also spoke, but its words are not in this file" in text and "voice failed" in text
    assert "Note:" not in run(cmd, write(tmp_path)).stdout.decode()
    assert run(cmd, write(tmp_path, [CALL[0]])).stdout.decode() == "(nothing was said in this file)\n"
    r = run(cmd, tmp_path / "nothing-here.jsonl")
    assert r.returncode == 1 and b"can't read" in r.stderr


@pytest.mark.parametrize("cmd", BOTH)
def test_transcript_on_a_windows_console_and_in_a_linked_install(cmd, tmp_path):
    if os.name != "nt":  # links need special rights on Windows
        (tmp_path / "linked").symlink_to(SCRIPTS, target_is_directory=True)
        cmd = [cmd[0], cmd[1].replace(str(SCRIPTS), str(tmp_path / "linked"))]
    r = run(cmd, write(tmp_path), "--bot-name", "Juno", PYTHONIOENCODING="cp1252")
    assert r.stdout.decode() == TEXT, r.stderr
