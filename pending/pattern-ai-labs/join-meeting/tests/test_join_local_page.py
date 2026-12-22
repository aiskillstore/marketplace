"""join.py with a page on this computer: a new call opens the tunnel, and a restart
(which has no tunnel key) says that the page is lost. The restart crashed before 1.1.30."""
import asyncio
import json
import sys

import pytest

from test_join_signals import FakeClient, prepare


class PageClient(FakeClient):
    async def create_call(self, **params):
        return {"call_id": "call_test", "tunnel_id": "tid", "tunnel_access_key": "tkey"}

    async def connect_ws(self, call_id):
        yield {"event": "call.state", "status": "bot_ready"}
        yield {"event": "call.ended", "reason": "left"}


def run_join(monkeypatch, tmp_path, capsys, saved_call, extra=()):
    join = prepare(monkeypatch, tmp_path)
    monkeypatch.setattr(join, "AgentCallClient", PageClient)
    monkeypatch.setattr(sys, "argv", ["join.py", "https://meet.google.com/abc-defg-hij", "--mode", "webpage-av",
                                      "--voice-strategy", "direct", *extra])
    tunnels = []

    class FakeTunnel:
        def __init__(self, **kwargs):
            tunnels.append((kwargs["tunnel_id"], kwargs["tunnel_access_key"]))

        async def connect(self):
            pass

        async def close(self):
            pass

    async def still_active(*args):
        return True, ""

    monkeypatch.setattr(join, "check_call_active", still_active)
    monkeypatch.setattr(join, "TunnelClient", FakeTunnel)
    if saved_call:
        (tmp_path / join.STATE_FILE).write_text(json.dumps({"call_id": "call_test"}))
    asyncio.run(join.main())
    return tunnels, [json.loads(line) for line in capsys.readouterr().out.splitlines() if line.startswith("{")]


def test_new_call_opens_the_tunnel(monkeypatch, tmp_path, capsys):
    tunnels, events = run_join(monkeypatch, tmp_path, capsys, saved_call=False)
    assert tunnels == [("tid", "tkey")]
    assert not [e for e in events if e["event"] == "tunnel.error"]


def test_restart_says_that_the_page_is_lost(monkeypatch, tmp_path, capsys):
    tunnels, events = run_join(monkeypatch, tmp_path, capsys, saved_call=True)
    assert tunnels == []
    # After the connection is open, so a command sent in reply is not lost.
    assert [e["event"] for e in events] == ["recovering", "call.state", "tunnel.error", "call.ended"]
    assert "meeting.leave" in events[2]["message"]


@pytest.mark.parametrize("extra", [("--webpage-url", "https://example.com/")])
def test_restart_with_a_public_page_says_nothing(monkeypatch, tmp_path, capsys, extra):
    _, events = run_join(monkeypatch, tmp_path, capsys, True, extra)
    assert not [e for e in events if e["event"] == "tunnel.error"]
