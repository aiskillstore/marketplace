"""Which local address a tunnel request reaches: the page, the shared screen, and nothing else.
Real processes (run.sh's join and the visual bridges) against the fake server of test_reconnect.py.

Run: python3 -m pytest -q tests/test_tunnel_paths.py   (Node parts need scripts/node/node_modules)"""

import asyncio
import functools
import http.server
import threading

import pytest

import test_join_reconnect as J
import test_reconnect as T
from test_reconnect import until

FILES = {
    "index.html": "the page",
    "my photo.txt": "space",
    "あ é.txt": "letters",
    "100%.txt": "percent",
    "logo@2x.txt": "at",
    "@scope/pkg.txt": "scope",
}


def serve(folder):
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(folder))
    handler.func.log_message = lambda *a, **k: None
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


@pytest.fixture
def ports(tmp_path):
    for name, text in FILES.items():
        f = tmp_path / "page" / name
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_text(text)
    (tmp_path / "share").mkdir()
    (tmp_path / "share" / "index.html").write_text("the shared screen")
    servers = [serve(tmp_path / "page"), serve(tmp_path / "share")]
    yield [s.server_address[1] for s in servers]
    for s in servers:
        s.shutdown()


async def check(srv, script, share_port):
    for path, text in {
        "/ui/": "the page",
        "/ui": "the page",
        "/ui/?name=Juno&ws=wss://x/y": "the page",
        "/ui/my photo.txt": "space",
        "/ui/あ é.txt": "letters",
        "/ui/100%.txt": "percent",
        "/ui/logo@2x.txt": "at",
        "/ui/@scope/pkg.txt?v=1": "scope",
        "/screenshare/": "the shared screen",
        "/screenshare?_acv=1": "the shared screen",
    }.items():
        page = await srv.get_page(path)
        assert (page["status"], page["body"]) == (200, text), f"{path}: {page}"
    # A look-alike must not lead to another address: before 1.1.30 the first one reached the other
    # server in Python (AgentCall refuses such paths, so it could not be used).
    for path in (f"/ui@127.0.0.1:{share_port}/", "/ui5/", "/screenshare5/"):
        page = await srv.get_page(path)
        assert page["status"] == 404, f"{path}: {page}"
    assert script.p.returncode is None, script.err


@pytest.mark.parametrize("cmd", J.JOINS)
def test_join(cmd, tmp_path, ports):
    async def body(srv, join, state):
        await until(lambda: srv.tunnel, "the tunnel", join)
        await check(srv, join, ports[1])
    J.scenario(cmd, tmp_path, body, ["--mode", "webpage-av-screenshare", "--port", str(ports[0]),
                                     "--screenshare-port", str(ports[1])])


@pytest.mark.parametrize("cmd", [b.values[0] for b in T.VISUAL], ids=[b.id for b in T.VISUAL])
def test_visual_bridge(cmd, ports):
    if cmd[0] == "node" and not T.NODE:
        pytest.skip("node / ws not installed")

    async def body(srv, bridge):
        await until(lambda: srv.tunnel, "the tunnel", bridge)
        await bridge.send(command="screenshare.start", port=ports[1])
        await until(lambda: "screenshare.started" in bridge.names(), "the share", bridge)
        await bridge.send(command="webpage.open", port=ports[1])
        await until(lambda: "webpage.opened" in bridge.names(), "the webpage", bridge)
        assert (await srv.get_page("/webpage/"))["body"] == "the shared screen"
        await check(srv, bridge, ports[1])
    T.scenario([*cmd, "--ui-port", str(ports[0])], body)
