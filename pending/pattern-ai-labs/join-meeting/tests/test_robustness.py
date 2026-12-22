"""Small things that broke scripts before 1.1.30: leaving, broken input, a first connection that fails,
redirects, the key file, the update check. Real processes where it matters.

Run: python3 -m pytest -q tests/test_robustness.py   (Node parts need scripts/node/node_modules)"""

import asyncio
import contextlib
import http.server
import importlib.util
import json
import os
import shutil
import stat
import subprocess
import sys
import threading
import urllib.parse
from datetime import datetime, timezone
from pathlib import Path

import pytest
from aiohttp import web

import test_join_reconnect as J
import test_reconnect as T
from test_reconnect import SCRIPTS, until

ALL = [b.values[0] for b in T.BRIDGES]
IDS = [b.id for b in T.BRIDGES]


def skip_without_node(cmd):
    if cmd[0] == "node" and not T.NODE:
        pytest.skip("node / ws not installed")


@pytest.mark.parametrize("cmd", ALL, ids=IDS)
def test_broken_input_is_ignored_and_leave_ends_the_script(cmd):
    """`null` crashed the Node bridges and stopped the Python ones listening; the Node ones stayed after leave."""
    skip_without_node(cmd)

    async def body(srv, bridge):
        for line in (b"null\n", b"42\n", b"[]\n", b"{broken\n"):
            bridge.p.stdin.write(line)
        await bridge.send(command="raise_hand")
        await until(lambda: any(c["type"] == "meeting.raise_hand" for c in srv.commands), "the next command", bridge)
        await bridge.send(command="leave")
        await until(lambda: srv.commands[-1]["type"] == "meeting.leave", "the leave command", bridge)
        await asyncio.sleep(1.5)
        assert bridge.p.returncode is None  # waits until the bot has really left
        srv.call_status = "ended"
        assert await asyncio.wait_for(bridge.p.wait(), 5) == 0
        assert srv.deleted == 0 and "connection_lost" not in json.dumps(bridge.events)
    T.scenario(cmd, body)


@pytest.mark.parametrize("why", ["offline", "no bot yet"])
@pytest.mark.parametrize("cmd", ALL, ids=IDS)
def test_leave_that_gets_lost_still_ends_the_call(cmd, why):
    """The bridge used to exit here with the call open (and billed)."""
    skip_without_node(cmd)

    async def body(srv, bridge):
        if why == "offline":
            await srv.offline()
            await bridge.send(command="leave")
            await asyncio.sleep(5)
            assert bridge.p.returncode is None
            await srv.online()
        else:  # the server answers "bot_not_connected", nothing ends
            await bridge.send(command="leave")
            await until(lambda: srv.commands, "the leave command", bridge)
            with contextlib.suppress(ConnectionError):  # the Python bridges have hung up by now
                await srv.ws.send_json({"type": "command.error", "command": "meeting.leave", "reason": "bot_not_connected"})
        assert await asyncio.wait_for(bridge.p.wait(), 45) == 0
        assert srv.deleted == 1 and "connection_lost" not in json.dumps(bridge.events)
    T.scenario(cmd, body)


@pytest.mark.parametrize("cmd", ALL, ids=IDS)
def test_first_connection_fails(cmd, monkeypatch):
    """The call is open (and billed) by then: keep trying instead of quitting."""
    skip_without_node(cmd)

    class Refusing(T.FakeAgentCall):
        refuse = {"ws": 2, "tunnel": 2}

        def __init__(self):
            super().__init__()
            self.refuse = dict(ws=2, tunnel=2)

        async def _ws(self, req):
            if self.refuse["ws"]:
                self.refuse["ws"] -= 1
                return web.Response(status=503)
            return await super()._ws(req)

        async def _tunnel(self, req):
            if self.refuse["tunnel"]:
                self.refuse["tunnel"] -= 1
                return web.Response(status=503)
            return await super()._tunnel(req)

    monkeypatch.setattr(T, "FakeAgentCall", Refusing)

    async def body(srv, bridge):
        if "visual" in cmd[-1]:
            await until(lambda: srv.tunnel, "the tunnel", bridge)
            assert (await srv.get_page("/ui/"))["status"] == 200
        await bridge.send(command="raise_hand")
        await until(lambda: srv.commands, "a command", bridge)
        assert "call.ended" not in bridge.names()
    T.scenario(cmd, body)


@pytest.mark.parametrize("cmd", [b.values[0] for b in T.VISUAL], ids=[b.id for b in T.VISUAL])
def test_task_list_errors_reach_the_agent(cmd):
    skip_without_node(cmd)

    async def body(srv, bridge):
        await srv.ws.send_json({"event": "command.ack", "command": "tasks.set"})  # the bridge acked it itself
        await srv.ws.send_json({"event": "command.error", "command": "tasks.set", "reason": "voice_not_ready", "message": "m"})
        await until(lambda: "command.error" in bridge.names(), "the error", bridge)
        assert "command.ack" not in bridge.names()
    T.scenario([*cmd, "--voice-strategy", "realtime"], body)


class Redirects(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        path = urllib.parse.unquote(self.path)
        targets = {"/old": "/new?x=1", "/away": "https://example.com/", "/loop": "/loop", "/rel/a": "b",
                   "/other-name": f"http://127.0.0.1:{self.server.server_address[1]}/new"}
        self.send_response(302 if path in targets else 200)
        if path in targets:
            self.send_header("Location", targets[path])
        self.end_headers()
        self.wfile.write(path.encode())

    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        self.send_response(303 if self.path == "/form" else 200)
        if self.path == "/form":
            self.send_header("Location", "/thanks")
        self.end_headers()
        self.wfile.write(b"POST " + body)

    def log_message(self, *a):
        pass


@pytest.mark.parametrize("cmd", [*[c.values[0] for c in J.JOINS], *[b.values[0] for b in T.VISUAL]],
                         ids=[*[c.id for c in J.JOINS], *[b.id for b in T.VISUAL]])
def test_redirects_stay_on_the_local_server(cmd, tmp_path):
    skip_without_node(cmd)
    local = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Redirects)
    threading.Thread(target=local.serve_forever, daemon=True).start()
    port = str(local.server_address[1])

    async def check(srv, script, *_):
        await until(lambda: srv.tunnel, "the tunnel", script)
        page = await srv.get_page("/ui/old")
        assert (page["status"], page["body"]) == (200, "/new?x=1")
        assert (await srv.get_page("/ui/rel/a"))["body"] == "/rel/b"
        assert (await srv.get_page("/ui/other-name"))["body"] == "/new"
        page = await srv.get_page("/ui/away")  # the browser goes there, not this computer
        assert page["status"] == 302 and {k.lower(): v for k, v in page["headers"].items()}["location"] == "https://example.com/"
        assert (await srv.get_page("/ui/loop"))["status"] == 502
        assert (await srv.get_page("/ui/send", "POST", "hi"))["body"] == "POST hi"
        assert (await srv.get_page("/ui/form", "POST", "hi"))["body"] == "/thanks"

    if "join" in cmd[-1]:
        J.scenario(cmd, tmp_path, check, ["--mode", "webpage-av", "--port", port])
    else:
        T.scenario([*cmd, "--ui-port", port], check)
    local.shutdown()


def load(name):
    spec = importlib.util.spec_from_file_location(f"robust_{name}", SCRIPTS / "python" / f"{name}.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest.mark.skipif(os.name == "nt", reason="Windows has no such file modes")
@pytest.mark.parametrize("before", [None, '{"api_key": "old", "name": "Zoë"}', "null"])
def test_key_file_is_private(tmp_path, before, monkeypatch):
    register = load("register")
    config = tmp_path / ".agentcall" / "config.json"
    monkeypatch.setattr(register, "CONFIG_PATH", config)
    if before:
        config.parent.mkdir()
        config.write_text(before, encoding="utf-8")
        config.chmod(0o644)
    register._save_key("new")
    assert stat.S_IMODE(config.stat().st_mode) == 0o600
    assert json.loads(config.read_text(encoding="utf-8")) == ({"api_key": "new", "name": "Zoë"} if before and "Zo" in before else {"api_key": "new"})


@pytest.mark.parametrize("lang", ["python", "node"])
@pytest.mark.parametrize("cached", ["old version", "same version", "null"])
def test_update_check_after_an_update(tmp_path, lang, cached):
    """The answer from before an update ("update available") was shown for up to 7 days after it."""
    if lang == "node" and not shutil.which("node"):
        pytest.skip("node not installed")
    current = json.loads((SCRIPTS.parent / ".claude-plugin" / "plugin.json").read_text(encoding="utf-8"))["version"]
    now = datetime.now(timezone.utc).isoformat()
    result = {"current_version": "1.0.0" if cached == "old version" else current, "latest_version": "9.9.9", "update_available": True}
    (tmp_path / ".agentcall").mkdir()
    (tmp_path / ".agentcall" / "update-check.json").write_text(
        "null" if cached == "null" else json.dumps({"last_checked": now, "cached_result": result}))
    env = dict(os.environ, HOME=str(tmp_path), USERPROFILE=str(tmp_path))
    env["https_proxy"] = env["HTTPS_PROXY"] = "http://127.0.0.1:9"  # no network in this test
    offline = 'data:text/javascript,import h from "https"; h.get = () => { throw new Error("offline"); };'
    cmd = ([sys.executable, str(SCRIPTS / "python" / "check_update.py")] if lang == "python"
           else ["node", "--import", offline, str(SCRIPTS / "node" / "check_update.js")])
    done = subprocess.run(cmd, env=env, capture_output=True, text=True, timeout=30)
    out = json.loads(done.stdout)
    assert done.returncode == 0 and out["current_version"] == current
    assert (out["latest_version"] == "9.9.9") == (cached == "same version")
