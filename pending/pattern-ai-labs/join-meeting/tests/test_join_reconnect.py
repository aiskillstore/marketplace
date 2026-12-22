"""Network drops with run.sh's join.py / join.js (real processes) against the fake server of
test_reconnect.py. The call goes on during a drop, so join must come back by itself, rebuild
the tunnel, and stop only when the server says the call is over.

Run: python3 -m pytest -q tests/test_join_reconnect.py   (Node parts need scripts/node/node_modules)"""

import asyncio
import json
import os
import sys
from datetime import datetime, timezone

import pytest
from aiohttp import WSMsgType, web

import test_reconnect as T
from test_reconnect import CALL, SCRIPTS, node_only, slides, until  # noqa: F401  (slides is a fixture)

STATE = ".agentcall-state.json"
JOINS = [
    pytest.param([sys.executable, str(SCRIPTS / "python" / "join.py")], id="join.py"),
    pytest.param(["node", str(SCRIPTS / "node" / "join.js")], id="join.js", marks=node_only),
]
pytestmark = pytest.mark.parametrize("cmd", JOINS)


class Server(T.FakeAgentCall):
    """Like the real one: sends call.state on every connection. Can refuse the first connections."""

    def __init__(self):
        super().__init__()
        self.created = 0
        self.refuse_ws = self.refuse_tunnel = 0

    async def _create(self, req):
        self.created += 1
        return await super()._create(req)

    async def _tunnel(self, req):
        if self.refuse_tunnel > 0:
            self.refuse_tunnel -= 1
            return web.Response(status=503)
        return await super()._tunnel(req)

    async def _ws(self, req):
        if self.session_gone:
            return web.Response(status=410, text="call session not active")
        if self.refuse_ws > 0:
            self.refuse_ws -= 1
            return web.Response(status=503)
        ws = web.WebSocketResponse()
        await ws.prepare(req)
        await ws.send_json({"event": "call.state", "status": self.call_status})
        self.ws = ws
        self.command_lines += 1
        async for m in ws:
            if m.type != WSMsgType.TEXT:
                break
            self.commands.append(json.loads(m.data))
        return ws


class Join(T.Bridge):
    def __init__(self, cmd, srv, folder, extra=()):
        super().__init__(cmd, srv)
        self.folder, self.extra = folder, extra

    async def __aenter__(self):
        env = dict(os.environ, AGENTCALL_API_KEY="ak_test")
        self.p = await asyncio.create_subprocess_exec(
            *self.cmd, "https://meet.google.com/abc-defg-hij", "--voice-strategy", "direct",
            "--api-url", f"http://127.0.0.1:{self.srv.port}", *self.extra, cwd=self.folder,
            stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE, env=env)
        self.tasks = [asyncio.create_task(self._out()), asyncio.create_task(self._err())]
        return self

    def names(self):
        return [e.get("event") or e.get("type") for e in self.events]


def scenario(cmd, tmp_path, body, extra=(), saved_call=False, start_offline=False):
    folder = tmp_path / "run"
    folder.mkdir()
    if saved_call:
        (folder / STATE).write_text(json.dumps({"call_id": CALL, "created_at": datetime.now(timezone.utc).isoformat()}))

    async def go():
        srv = Server()
        await srv.online()
        if start_offline:
            await srv.offline()
        try:
            async with Join(cmd, srv, folder, extra) as join:
                await body(srv, join, folder / STATE)
        finally:
            await srv.runner.cleanup()
    asyncio.run(go())


def test_comes_back_with_its_page_after_the_network_was_off(cmd, tmp_path, slides):
    async def body(srv, join, state):
        await until(lambda: "call.state" in join.names() and srv.tunnel, "the first connections", join)
        await srv.offline()
        await until(lambda: "ws.closed" in join.names(), "ws.closed", join)
        await join.send(type="tts.speak", text="hello", request_id="r1")
        await until(lambda: "command.error" in join.names(), "the answer to a command while offline", join)
        error = join.events[-1]
        assert (error["command"], error["reason"], error["request_id"]) == ("tts.speak", "not_connected", "r1")
        await asyncio.sleep(4)
        assert join.p.returncode is None and "call.ended" not in join.names() and state.exists(), join.err
        await srv.online()
        await until(lambda: join.names().count("call.state") == 2 and srv.tunnel, "both connections", join)
        assert (await srv.get_page("/ui/"))["body"] == "my slides"
        await join.send(type="events.replay")
        await until(lambda: srv.commands == [{"type": "events.replay"}], "the command", join)
        assert srv.created == 1 and join.names().count("ws.closed") == 1
    scenario(cmd, tmp_path, body, ["--mode", "webpage-av", "--port", str(slides)])


@pytest.mark.parametrize("gone", ["ended", "session_gone"])
def test_stops_when_the_call_is_over(cmd, gone, tmp_path):
    async def body(srv, join, state):
        await until(lambda: srv.ws, "the first connection", join)
        if gone == "ended":
            srv.call_status = "ended"
        else:
            srv.session_gone = True
        srv.ws._req.transport.abort()
        assert await asyncio.wait_for(join.p.wait(), 20) == 0
        await asyncio.sleep(0.2)
        assert join.names()[-1] == "call.ended" and not state.exists()
    scenario(cmd, tmp_path, body)


def test_keeps_trying_when_the_first_connection_fails(cmd, tmp_path, slides):
    """The call is already open (and billed) then; the bot joins once the tunnel is there."""
    async def body(srv, join, state):
        srv.refuse_ws = srv.refuse_tunnel = 2
        await until(lambda: "call.state" in join.names() and srv.tunnel, "both connections", join, 25)
        assert join.names() == ["call.created", "tunnel.error", "ws.error", "call.state"]
        assert srv.created == 1 and state.exists()
    scenario(cmd, tmp_path, body, ["--mode", "webpage-av", "--port", str(slides)])


def test_leave_during_a_drop_is_not_lost(cmd, tmp_path):
    async def body(srv, join, state):
        await until(lambda: "call.state" in join.names(), "the first connection", join)
        await srv.offline()
        await until(lambda: "ws.closed" in join.names(), "ws.closed", join)
        await join.send(type="meeting.leave")
        await asyncio.sleep(1)
        await srv.online()
        await until(lambda: srv.commands == [{"type": "meeting.leave"}], "the leave command", join)
        await srv.ws.send_json({"event": "call.ended", "reason": "left"})
        assert await asyncio.wait_for(join.p.wait(), 10) == 0
        assert not state.exists()
    scenario(cmd, tmp_path, body)


def test_restart_without_network_keeps_the_open_call(cmd, tmp_path):
    async def body(srv, join, state):
        await until(lambda: "ws.error" in join.names(), "ws.error", join)
        await asyncio.sleep(1)
        assert join.names() == ["recovering", "ws.error"] and state.exists()
        await srv.online()
        await until(lambda: "call.state" in join.names(), "the connection", join)
        assert srv.created == 0
    scenario(cmd, tmp_path, body, saved_call=True, start_offline=True)


def test_restart_after_the_call_ended_starts_a_new_one(cmd, tmp_path):
    async def body(srv, join, state):
        srv.call_status = "ended"
        await until(lambda: "call.state" in join.names(), "the connection", join)
        assert join.names()[:3] == ["recovering", "recovery_failed", "call.created"] and srv.created == 1
        assert join.events[1]["reason"] == "call already ended"
    scenario(cmd, tmp_path, body, saved_call=True)
