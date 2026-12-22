"""Network drops: all four bridges (real processes) against a fake AgentCall server that can
go offline. The call goes on during a drop, so a bridge must come back by itself, rebuild the
tunnel and share the local page again; it stops only when the server says the call is over.

Run: python3 -m pytest -q tests/test_reconnect.py   (Node parts need scripts/node/node_modules)"""

import asyncio
import functools
import http.server
import json
import os
import shutil
import sys
import threading
import time
from pathlib import Path

import pytest
from aiohttp import WSMsgType, web

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts"
CALL = "call-test"
NODE = shutil.which("node") and (SCRIPTS / "node" / "node_modules" / "ws").exists()
node_only = pytest.mark.skipif(not NODE, reason="node / ws not installed")
BRIDGES = [
    pytest.param([sys.executable, str(SCRIPTS / "python" / "bridge.py")], id="bridge.py"),
    pytest.param([sys.executable, str(SCRIPTS / "python" / "bridge-visual.py")], id="bridge-visual.py"),
    pytest.param(["node", str(SCRIPTS / "node" / "bridge.js")], id="bridge.js", marks=node_only),
    pytest.param(["node", str(SCRIPTS / "node" / "bridge-visual.js")], id="bridge-visual.js", marks=node_only),
]
VISUAL = [BRIDGES[1], BRIDGES[3]]


class FakeAgentCall:
    def __init__(self):
        self.port = 0
        self.runner = None
        self.ws = None              # the bridge's command line
        self.tunnel = None
        self.commands = []          # what the bridge sent on the command line
        self.command_lines = self.tunnels = 0
        self.call_status = "bot_ready"
        self.session_gone = False   # 410: the call has no live session any more
        self.confirm_share = True   # answer screenshare.stop / start like the real bot
        self.pages = {}
        self.deleted = 0            # DELETE /v1/calls/{id}

    async def online(self):
        app = web.Application()
        app.router.add_post("/v1/calls", self._create)
        app.router.add_get(f"/v1/calls/{CALL}", self._status)
        app.router.add_get(f"/v1/calls/{CALL}/ws", self._ws)
        app.router.add_delete(f"/v1/calls/{CALL}", self._delete)
        app.router.add_get("/internal/tunnel/connect", self._tunnel)
        self.runner = web.AppRunner(app, shutdown_timeout=0.1)
        await self.runner.setup()
        site = web.TCPSite(self.runner, "127.0.0.1", self.port)
        await site.start()
        self.port = self.port or site._server.sockets[0].getsockname()[1]

    async def offline(self):
        """Everything breaks at once and new connections are refused (Wi-Fi off)."""
        for ws in (self.ws, self.tunnel):
            if ws is not None and ws._req.transport:
                ws._req.transport.abort()
        self.ws = self.tunnel = None
        await self.runner.cleanup()

    async def _create(self, req):
        body = await req.json()
        out = {"call_id": CALL, "status": "bot_joining"}
        if body.get("ui_port"):
            out.update(tunnel_id="tid-1", tunnel_access_key="k", tunnel_url="https://t.conn.test/k/k/ui/")
        return web.json_response(out, status=201)

    async def _status(self, req):
        return web.json_response({"call_id": CALL, "status": self.call_status, "end_reason": "left"})

    async def _delete(self, req):
        self.deleted += 1
        self.call_status = "ended"
        return web.json_response({"status": "ended"})

    async def _ws(self, req):
        if self.session_gone:
            return web.Response(status=410, text="call session not active")
        ws = web.WebSocketResponse()
        await ws.prepare(req)
        await self._hello(ws)
        self.ws = ws
        self.command_lines += 1
        async for m in ws:
            if m.type != WSMsgType.TEXT:
                break
            cmd = json.loads(m.data)
            self.commands.append(cmd)
            if self.confirm_share and cmd["type"] == "screenshare.stop":
                await ws.send_json({"type": "screenshare.stopped"})
            if self.confirm_share and cmd["type"] == "screenshare.start":
                await ws.send_json({"type": "screenshare.started", "url": cmd["url"]})
        return ws

    async def _hello(self, ws):
        pass

    async def _tunnel(self, req):
        ws = web.WebSocketResponse()
        await ws.prepare(req)
        reg = json.loads((await ws.receive()).data)
        assert reg["type"] == "tunnel.register" and reg["payload"]["tunnel_id"] == "tid-1"
        self.tunnel = ws
        self.tunnels += 1
        async for m in ws:
            if m.type != WSMsgType.TEXT:
                break
            msg = json.loads(m.data)
            self.pages[msg["request_id"]].set_result(msg["payload"])
        return ws

    async def get_page(self, path, method="GET", body=""):
        """Load a page through the tunnel, like the meeting bot's browser."""
        rid = f"r{time.monotonic_ns()}"
        self.pages[rid] = asyncio.get_running_loop().create_future()
        await self.tunnel.send_json({"type": "http.request", "request_id": rid,
                                     "payload": {"request_id": rid, "method": method, "path": path, "headers": {}, "body": body}})
        return await asyncio.wait_for(self.pages[rid], 5)

    def shares(self):
        return [c["type"].split(".")[1] for c in self.commands if c["type"].startswith("screenshare.")]


class StateServer(FakeAgentCall):
    """Sends call.state on every connection, like the real one."""
    def __init__(self):
        super().__init__()
        self.call_status = "bot_joining"

    async def _hello(self, ws):
        await ws.send_json({"event": "call.state", "status": self.call_status})


class Bridge:
    def __init__(self, cmd, srv):
        self.cmd, self.srv, self.events, self.err = cmd, srv, [], ""

    async def __aenter__(self):
        env = dict(os.environ, AGENTCALL_API_URL=f"http://127.0.0.1:{self.srv.port}", AGENTCALL_API_KEY="ak_test")
        self.p = await asyncio.create_subprocess_exec(
            *self.cmd, "https://meet.google.com/abc-defg-hij", "--name", "Juno",
            stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE, env=env)
        self.tasks = [asyncio.create_task(self._out()), asyncio.create_task(self._err())]
        await until(lambda: self.srv.ws, "the first connection", self)
        return self

    async def __aexit__(self, *exc):
        if self.p.returncode is None:
            self.p.kill()
        await self.p.wait()
        for t in self.tasks:
            t.cancel()

    async def _out(self):
        async for line in self.p.stdout:
            self.events.append(json.loads(line))

    async def _err(self):
        async for line in self.p.stderr:
            self.err += line.decode(errors="replace")  # Windows writes its own character set

    async def send(self, **cmd):
        self.p.stdin.write((json.dumps(cmd) + "\n").encode())
        await self.p.stdin.drain()

    def names(self):
        return [e["event"] for e in self.events]


async def until(cond, what, bridge, timeout=15):
    end = time.monotonic() + timeout
    while not cond():
        if time.monotonic() > end:
            raise AssertionError(f"timeout: {what}\nevents: {bridge.events}\nstderr:\n{bridge.err}")
        await asyncio.sleep(0.05)


@pytest.fixture
def slides(tmp_path):
    (tmp_path / "index.html").write_text("my slides")
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(tmp_path))
    handler.func.log_message = lambda *a, **k: None
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield srv.server_address[1]
    srv.shutdown()


def scenario(cmd, body):
    async def go():
        srv = FakeAgentCall()
        await srv.online()
        try:
            async with Bridge(cmd, srv) as bridge:
                await body(srv, bridge)
        finally:
            await srv.runner.cleanup()
    asyncio.run(go())


@pytest.mark.parametrize("cmd", BRIDGES)
def test_comes_back_after_the_network_was_off(cmd):
    """"Can't reach AgentCall" is not "the call is over" (it used to quit after 1 second)."""
    async def body(srv, bridge):
        await srv.offline()
        await asyncio.sleep(5)
        assert bridge.p.returncode is None and "call.ended" not in bridge.names(), bridge.err
        await srv.online()
        await until(lambda: srv.ws and srv.command_lines == 2, "the command line", bridge)
        await bridge.send(command="send_chat", message="still here")
        await until(lambda: {"type": "meeting.send_chat", "message": "still here"} in srv.commands, "the chat command", bridge)
        assert "call.ended" not in bridge.names()
    scenario(cmd, body)


@pytest.mark.parametrize("gone", ["ended", "session_gone"])
@pytest.mark.parametrize("cmd", BRIDGES)
def test_stops_when_the_call_is_over(cmd, gone):
    async def body(srv, bridge):
        if gone == "ended":
            srv.call_status = "ended"
        else:
            srv.session_gone = True
        srv.ws._req.transport.abort()
        await asyncio.wait_for(bridge.p.wait(), 20)
        await asyncio.sleep(0.2)
        assert bridge.names()[-1] == "call.ended"
    scenario(cmd, body)


@pytest.mark.parametrize("cmd", VISUAL)
def test_slides_are_shared_again_after_a_drop(cmd, slides):
    async def body(srv, bridge):
        await bridge.send(command="screenshare.start", port=slides)
        await until(lambda: "screenshare.started" in bridge.names(), "the share", bridge)
        assert srv.shares() == ["start"]
        await srv.offline()
        await asyncio.sleep(4)
        await srv.online()
        await until(lambda: srv.shares() == ["start", "stop", "start"], "the second share", bridge, 25)
        first, second = [c["url"] for c in srv.commands if c["type"] == "screenshare.start"]
        assert second.startswith("https://t.conn.test/k/k/screenshare/?_acv=") and second != first
        page = await srv.get_page("/screenshare/")
        assert page["status"] == 200 and page["body"] == "my slides"
        await until(lambda: bridge.names().count("screenshare.started") == 2, "the started event", bridge)
        assert "screenshare.stopped" not in bridge.names()  # our own stop is not news for the agent
        await asyncio.sleep(2)
        assert srv.shares() == ["start", "stop", "start"] and srv.tunnels == 2  # once per drop
    scenario(cmd, body)


@pytest.mark.parametrize("what", ["nothing", "public url", "stopped"])
@pytest.mark.parametrize("cmd", VISUAL)
def test_nothing_is_shared_again_without_need(cmd, what, slides):
    async def body(srv, bridge):
        if what == "public url":
            await bridge.send(command="screenshare.start", url="https://example.com/slides")
            await until(lambda: "screenshare.started" in bridge.names(), "the share", bridge)
        if what == "stopped":
            await bridge.send(command="screenshare.start", port=slides)
            await until(lambda: "screenshare.started" in bridge.names(), "the share", bridge)
            await bridge.send(command="screenshare.stop")
            await until(lambda: "screenshare.stopped" in bridge.names(), "the stop", bridge)
        before = srv.shares()
        await srv.offline()
        await srv.online()
        await until(lambda: srv.tunnel and srv.ws, "both connections", bridge)
        await asyncio.sleep(3)
        assert srv.shares() == before
        assert (await srv.get_page("/ui/"))["status"] == 200  # the avatar page works again
    scenario(cmd, body)


@pytest.mark.parametrize("cmd", VISUAL)
def test_waits_for_the_zoom_bot_to_be_back(cmd, slides):
    async def body(srv, bridge):
        await bridge.send(command="screenshare.start", port=slides)
        await until(lambda: "screenshare.started" in bridge.names(), "the share", bridge)
        await srv.ws.send_json({"event": "call.zoom_rejoining", "rejoin_until": ""})
        await until(lambda: "call.zoom_rejoining" in bridge.names(), "zoom_rejoining", bridge)
        srv.tunnel._req.transport.abort()  # only the tunnel drops
        await until(lambda: srv.tunnels == 2, "the tunnel", bridge)
        await asyncio.sleep(3)
        assert srv.shares() == ["start"]
        await srv.ws.send_json({"event": "call.zoom_rejoined"})
        await until(lambda: srv.shares() == ["start", "stop", "start"], "the second share", bridge)
    scenario(cmd, body)


@pytest.mark.parametrize("cmd", VISUAL)
def test_zoom_bot_came_back_while_we_were_offline(cmd, slides):
    """call.zoom_rejoined is missed during the drop: the slides must still come back."""
    async def body(srv, bridge):
        await bridge.send(command="screenshare.start", port=slides)
        await until(lambda: "screenshare.started" in bridge.names(), "the share", bridge)
        await srv.ws.send_json({"event": "call.zoom_rejoining", "rejoin_until": ""})
        await until(lambda: "call.zoom_rejoining" in bridge.names(), "zoom_rejoining", bridge)
        await srv.offline()
        await asyncio.sleep(2)
        await srv.online()
        await until(lambda: srv.shares() == ["start", "stop", "start"], "the second share", bridge, 20)
    scenario(cmd, body)


@pytest.mark.parametrize("cmd", VISUAL)
def test_a_newer_share_wins(cmd, slides):
    """The agent shares something else while the re-share waits: no second re-share."""
    async def body(srv, bridge):
        await bridge.send(command="screenshare.start", port=slides)
        await until(lambda: "screenshare.started" in bridge.names(), "the share", bridge)
        await srv.ws.send_json({"event": "call.zoom_rejoining", "rejoin_until": ""})
        await until(lambda: "call.zoom_rejoining" in bridge.names(), "zoom_rejoining", bridge)
        srv.tunnel._req.transport.abort()
        await until(lambda: srv.tunnels == 2, "the tunnel", bridge)
        await asyncio.sleep(1.5)
        await bridge.send(command="screenshare.swap", url="https://example.com/other")
        await until(lambda: srv.shares() == ["start", "stop", "start"], "the swap", bridge)
        await srv.ws.send_json({"event": "call.zoom_rejoined"})
        await asyncio.sleep(3)
        assert srv.shares() == ["start", "stop", "start"]
        assert srv.commands[-1]["url"] == "https://example.com/other"
    scenario(cmd, body)


@pytest.mark.parametrize("cmd", BRIDGES)
def test_agent_hears_that_the_bot_is_in_although_we_were_offline(cmd, monkeypatch):
    """The bot joined during the drop: call.state (sent on every connect) tells it, once."""
    monkeypatch.setitem(globals(), "FakeAgentCall", StateServer)

    async def body(srv, bridge):
        await asyncio.sleep(0.3)
        assert "call.bot_ready" not in bridge.names()  # still joining
        await srv.offline()
        srv.call_status = "bot_ready"
        await srv.online()
        await until(lambda: "call.bot_ready" in bridge.names(), "call.bot_ready", bridge, 10)
        assert bridge.events[-1] == {"event": "call.bot_ready", "call_id": CALL}
        await srv.ws.send_json({"event": "call.bot_ready"})  # both arrive when the bot joins at that very moment
        await srv.offline()
        await srv.online()
        await until(lambda: srv.command_lines == 3, "the third connection", bridge)
        await asyncio.sleep(0.5)
        assert bridge.names().count("call.bot_ready") == 1
    scenario(cmd, body)


@pytest.mark.parametrize("cmd", BRIDGES)
def test_a_drop_after_the_bot_joined_is_no_second_bot_ready(cmd, monkeypatch):
    monkeypatch.setitem(globals(), "FakeAgentCall", StateServer)

    async def body(srv, bridge):
        srv.call_status = "bot_ready"
        await srv.ws.send_json({"event": "call.bot_ready", "zoom_name": "Ann"})
        await until(lambda: "call.bot_ready" in bridge.names(), "call.bot_ready", bridge)
        await srv.offline()
        await srv.online()
        await until(lambda: srv.command_lines == 2, "the second connection", bridge)
        await asyncio.sleep(0.5)
        assert [e for e in bridge.events if e["event"] == "call.bot_ready"] == [
            {"event": "call.bot_ready", "call_id": CALL, "zoom_name": "Ann"}]
    scenario(cmd, body)
