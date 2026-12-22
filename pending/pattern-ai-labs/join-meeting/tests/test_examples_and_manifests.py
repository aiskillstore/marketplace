"""Regression tests for plugin manifests, examples, and documentation accuracy."""

import json
import py_compile
import re
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
EXAMPLES = ROOT / "examples"


def test_manifests_are_valid_and_version_synced():
    claude = json.loads((ROOT / ".claude-plugin" / "plugin.json").read_text(encoding="utf-8"))
    market = json.loads((ROOT / ".claude-plugin" / "marketplace.json").read_text(encoding="utf-8"))
    grok = json.loads((ROOT / ".grok-plugin" / "plugin.json").read_text(encoding="utf-8"))
    gemini = json.loads((ROOT / "gemini-extension.json").read_text(encoding="utf-8"))
    node_pkg = json.loads((ROOT / "scripts" / "node" / "package.json").read_text(encoding="utf-8"))

    versions = {
        claude["version"],
        market["plugins"][0]["version"],
        grok["version"],
        gemini["version"],
        node_pkg["version"],
    }
    assert len(versions) == 1, f"Manifest version mismatch: {versions}"


def test_all_python_examples_compile():
    py_files = sorted(EXAMPLES.rglob("*.py"))
    assert py_files
    for path in py_files:
        py_compile.compile(str(path), doraise=True)


@pytest.mark.skipif(not shutil.which("node"), reason="node not installed")
def test_all_node_examples_pass_syntax_check():
    js_files = sorted(EXAMPLES.rglob("*.js"))
    assert js_files
    for path in js_files:
        res = subprocess.run(["node", "--check", str(path)], capture_output=True, text=True)
        assert res.returncode == 0, f"{path}: {res.stderr}"


def test_examples_ws_auth_cleanup_and_safety():
    # JS notetakers must hit /v1/calls/{id}, never /calls/{id}
    for rel in ("notetaker-simple/notetaker.js", "notetaker-smart/notetaker.js"):
        src = (EXAMPLES / rel).read_text(encoding="utf-8")
        assert "/v1/calls/${callId}" in src
        assert not re.search(r"\$\{API_BASE\}/calls/", src)
        assert "api_key=" in src

    # Python WS examples must authenticate WS connections and write UTF-8
    for rel in (
        "notetaker-simple/notetaker.py",
        "notetaker-smart/notetaker.py",
        "notetaker-multilingual/notetaker.py",
        "meeting-assistant/assistant.py",
        "meeting-assistant-smart/assistant.py",
        "support-agent/agent.py",
    ):
        src = (EXAMPLES / rel).read_text(encoding="utf-8")
        assert "api_key=" in src, f"{rel} missing api_key= on WS connection"
        assert 'encoding="utf-8"' in src, f"{rel} missing explicit UTF-8 encoding"

    # Raw WS examples must use "type", not "command", and support-agent must clean up in finally
    smart = (EXAMPLES / "meeting-assistant-smart" / "assistant.py").read_text(encoding="utf-8")
    assert '"command": "inject.natural"' not in smart
    assert '"command": "voice.context_update"' not in smart

    support = (EXAMPLES / "support-agent" / "agent.py").read_text(encoding="utf-8")
    assert '"command": "tts.speak"' not in support
    assert '"command": "meeting.leave"' not in support
    assert "finally:" in support and "requests.delete" in support

    # tools.py must not recommend eval(compile(ast.parse(...)))
    tools = (EXAMPLES / "meeting-assistant-smart" / "tools.py").read_text(encoding="utf-8")
    assert "eval(compile(ast.parse(" not in tools


def test_guides_use_relative_state_json_paths():
    for rel in (
        "SKILL.md",
        "references/guides/webpage-av.md",
        "references/guides/webpage-av-screenshare.md",
    ):
        text = (ROOT / rel).read_text(encoding="utf-8")
        assert "fetch('/state.json" not in text, f"{rel} still uses broken root-relative /state.json"
