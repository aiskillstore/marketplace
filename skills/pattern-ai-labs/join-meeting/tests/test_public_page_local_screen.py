"""A public page as the bot's camera (--webpage-url) and a shared screen from this computer.
The bot joins without a tunnel; the tunnel is only for the screen. Real processes against the
fake server of test_reconnect.py. Run: python3 -m pytest -q tests/test_public_page_local_screen.py"""

import asyncio

import pytest
from aiohttp import web

import test_join_reconnect as J
import test_reconnect as T
from test_reconnect import slides, until  # noqa: F401  (slides is a fixture)

PAGE = "https://example.com/avatar"
SCREEN = "https://t.conn.test/k/k/screenshare/"


def with_public_page(server_class, old_server=False):
    class PublicPage(server_class):
        body = None

        def __init__(self):
            super().__init__()
            self.call_status = "bot_joining"

        async def _create(self, req):
            self.body = await req.json()
            out = {"call_id": T.CALL, "status": "bot_joining", "tunnel_url": PAGE}
            if self.body["mode"] == "webpage-av-screenshare" and not old_server:
                out.update(tunnel_id="tid-1", tunnel_access_key="k", screenshare_tunnel_url=SCREEN)
            return web.json_response(out, status=201)
    return PublicPage


async def screen_works(srv):
    page = await srv.get_page("/screenshare/")
    assert (page["status"], page["body"]) == (200, "my slides")
    assert (await srv.get_page("/ui/"))["status"] == 502  # the page itself doesn't come from here


@pytest.mark.parametrize("cmd", J.JOINS)
def test_join_shares_the_screen_once_the_bot_has_joined(cmd, tmp_path, slides, monkeypatch):
    monkeypatch.setattr(J, "Server", with_public_page(J.Server))

    async def body(srv, join, state):
        await until(lambda: srv.tunnel and srv.ws, "both connections", join)
        assert srv.body["webpage_url"] == PAGE and "ui_port" not in srv.body
        await asyncio.sleep(0.5)
        assert srv.commands == []
        for _ in range(2):  # e.g. a Zoom bot that comes back: still shared only once
            await srv.ws.send_json({"event": "call.bot_ready"})
        await until(lambda: srv.commands, "the share", join)
        await screen_works(srv)
        assert srv.commands == [{"type": "screenshare.start", "url": SCREEN}]
    J.scenario(cmd, tmp_path, body, ["--mode", "webpage-av-screenshare", "--webpage-url", PAGE,
                                     "--screenshare-port", str(slides)])


@pytest.mark.parametrize("extra", [
    ["--mode", "webpage-av", "--webpage-url", PAGE],
    ["--mode", "webpage-av-screenshare", "--webpage-url", PAGE],  # no local port named
    ["--mode", "webpage-av-screenshare", "--webpage-url", PAGE, "--screenshare-url", "https://example.com/deck"],
], ids=["no screen", "no port", "public screen"])
@pytest.mark.parametrize("cmd", J.JOINS)
def test_join_opens_no_tunnel_without_need(cmd, extra, tmp_path, monkeypatch):
    monkeypatch.setattr(J, "Server", with_public_page(J.Server))

    async def body(srv, join, state):
        await until(lambda: "call.state" in join.names(), "the connection", join)
        await srv.ws.send_json({"event": "call.bot_ready"})
        await asyncio.sleep(1)
        assert srv.tunnels == 0 and srv.commands == [] and "tunnel.error" not in join.names()
    J.scenario(cmd, tmp_path, body, extra)


@pytest.mark.parametrize("cmd", [b.values[0] for b in T.VISUAL], ids=[b.id for b in T.VISUAL])
@pytest.mark.parametrize("old_server", [False, True], ids=["", "older server"])
def test_visual_bridge(cmd, old_server, slides, monkeypatch):
    if cmd[0] == "node" and not T.NODE:
        pytest.skip("node / ws not installed")
    monkeypatch.setattr(T, "FakeAgentCall", with_public_page(T.FakeAgentCall, old_server))

    async def body(srv, bridge):
        await bridge.send(command="screenshare.start", port=slides)
        if old_server:
            await until(lambda: "screenshare.error" in bridge.names(), "the error", bridge)
            assert srv.tunnels == 0
            return
        await until(lambda: "screenshare.started" in bridge.names(), "the share", bridge)
        assert srv.commands[-1]["url"].startswith(SCREEN + "?_acv=")
        await screen_works(srv)
        await srv.offline()
        await srv.online()
        await until(lambda: srv.shares() == ["start", "stop", "start"], "the share after a drop", bridge, 25)
        await screen_works(srv)
        await bridge.send(command="screenshare.swap", url="https://example.com/deck")
        await until(lambda: srv.commands[-1].get("url") == "https://example.com/deck", "a public screen", bridge)
    T.scenario([*cmd, "--webpage-url", PAGE], body)


@pytest.mark.parametrize("cmd", [b.values[0] for b in T.VISUAL], ids=[b.id for b in T.VISUAL])
def test_visual_bridge_shares_a_given_port_by_itself(cmd, slides, monkeypatch):
    if cmd[0] == "node" and not T.NODE:
        pytest.skip("node / ws not installed")
    monkeypatch.setattr(T, "FakeAgentCall", with_public_page(T.FakeAgentCall))

    async def body(srv, bridge):
        await asyncio.sleep(0.5)
        assert srv.shares() == []
        for _ in range(2):
            await srv.ws.send_json({"event": "call.bot_ready"})
        await until(lambda: "screenshare.started" in bridge.names(), "the share", bridge)
        await screen_works(srv)
        assert srv.shares() == ["start"]
    T.scenario([*cmd, "--webpage-url", PAGE, "--screenshare-port", str(slides)], body)


@pytest.mark.parametrize("cmd", [*[c.values[0] for c in J.JOINS], *[b.values[0] for b in T.VISUAL]],
                         ids=[*[c.id for c in J.JOINS], *[b.id for b in T.VISUAL]])
def test_shares_although_bot_ready_was_missed(cmd, tmp_path, slides, monkeypatch):
    """The bot joined while we were offline: call.state (sent on every connect) tells it."""
    if cmd[0] == "node" and not T.NODE:
        pytest.skip("node / ws not installed")
    join = "join" in cmd[-1]
    monkeypatch.setattr(J if join else T, "Server" if join else "FakeAgentCall",
                        with_public_page(J.Server if join else T.StateServer))

    async def body(srv, script, *_):
        await until(lambda: srv.ws and srv.tunnel, "both connections", script)
        srv.call_status = "bot_joining"
        await srv.offline()
        srv.call_status = "bot_ready"
        await srv.online()
        await until(lambda: any(c["type"] == "screenshare.start" for c in srv.commands), "the share", script, 20)

    extra = ["--webpage-url", PAGE, "--screenshare-port", str(slides)]
    if join:
        J.scenario(cmd, tmp_path, body, ["--mode", "webpage-av-screenshare", *extra])
    else:
        T.scenario([*cmd, *extra], body)
