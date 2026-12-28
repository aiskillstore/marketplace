"""The docs against the code: links work, and SKILL.md's table of commands is true for every script.

Run: python3 -m pytest -q tests/test_docs.py   (Node parts need scripts/node/node_modules)"""

import asyncio
import json
import os
import re
import subprocess

import pytest

import test_join_reconnect as J
import test_reconnect as T
from test_reconnect import SCRIPTS, until

ROOT = SCRIPTS.parent
SKILL = (ROOT / "SKILL.md").read_text(encoding="utf-8")
COMMANDS = SKILL[SKILL.index("## Commands (stdin)"):SKILL.index("## Default Behavior")]
TABLE = {}  # command -> {"bridge": "yes" / "realtime" / "–", "bridge-visual": ..., "run.sh": ...}
for row in COMMANDS[COMMANDS.index("**Where each command works**"):].split("\n\n")[1].splitlines()[2:]:
    names, *works = [cell.strip() for cell in row.strip("|").split("|")]
    for name in re.findall(r"`([^`]+)`", names):
        TABLE[name] = dict(zip(("bridge", "bridge-visual", "run.sh"), works))


def test_links_between_the_docs_work():
    broken = []
    for doc in ROOT.rglob("*.md"):
        if "node_modules" in doc.parts:
            continue
        text = re.sub(r"```.*?```", "", doc.read_text(encoding="utf-8"), flags=re.S)
        for target in re.findall(r"\[[^\]]+\]\(([^)#\s]+)", text):
            if not target.startswith(("http", "mailto:")) and not (doc.parent / target).exists():
                broken.append(f"{doc.relative_to(ROOT)} -> {target}")
    assert not broken


def test_every_shown_command_is_in_the_table():
    shown = set(re.findall(r'^\{"(?:type|command)": "([^"]+)"', COMMANDS, flags=re.M))
    assert len(shown) > 15 and shown <= set(TABLE)


def example(name):
    """The command as SKILL.md shows it, or just its name."""
    line = re.search(r'^(\{"(?:type|command)": "%s".*?\})(?:\s|$)' % re.escape(name), COMMANDS, flags=re.M)
    return json.loads(line[1]) if line else {"command": name}


# leave last: it ends the script. (tasks.set needs realtime in some scripts, so it is not sent here.)
ORDER = sorted((n for n, works in TABLE.items() if "realtime" not in works.values()), key=lambda n: n == "meeting.leave")


@pytest.mark.parametrize("cmd", [b.values[0] for b in T.BRIDGES], ids=[b.id for b in T.BRIDGES])
def test_bridges_take_exactly_these_commands(cmd):
    if cmd[0] == "node" and not T.NODE:
        pytest.skip("node / ws not installed")
    column = "bridge-visual" if "visual" in cmd[-1] else "bridge"

    async def body(srv, bridge):
        for i, name in enumerate(ORDER):
            await bridge.send(**{**example(name), "request_id": f"q{i}"})
        await until(lambda: any(c["type"] == "meeting.leave" for c in srv.commands), "leave", bridge, 30)
        srv.call_status = "ended"
        await asyncio.wait_for(bridge.p.wait(), 10)
        refused = {ORDER[int(e["request_id"][1:])] for e in bridge.events
                   if e["event"] == "command.error" and "unknown" in e.get("message", "")}
        assert refused == {n for n in ORDER if TABLE[n][column] == "–"}
    T.scenario(cmd, body)


@pytest.mark.parametrize("cmd", J.JOINS)
def test_run_sh_sends_these_commands(cmd, tmp_path):
    names = [n for n in ORDER if TABLE[n]["run.sh"] == "yes"]

    async def body(srv, join, state):
        await until(lambda: "call.state" in join.names(), "the connection", join)
        for name in names:
            await join.send(**{"type": name, **example(name)})
        await until(lambda: len(srv.commands) >= len(names), "all commands", join)
        assert [c["type"] for c in srv.commands] == names
    J.scenario(cmd, tmp_path, body)


@pytest.mark.parametrize("cmd", J.JOINS)
def test_run_sh_says_where_the_designs_work(cmd):
    """--template never worked here: an error 400, or a bot without a picture."""
    done = subprocess.run([*cmd, "https://meet.google.com/a", "--mode", "webpage-av", "--template", "ring"],
                          capture_output=True, text=True, timeout=30, env=dict(os.environ, AGENTCALL_API_KEY="x"))
    assert done.returncode != 0 and done.stdout == "" and "bridge-visual" in done.stderr
