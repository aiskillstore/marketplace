"""Zoom helper (zoom.py), Zoom options + events in the bridges, realtime as the default
strategy, and the register sign-up message. Run: pytest tests/"""

import asyncio
import importlib.util
import json
import os
import subprocess
import sys
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

import pytest

SCRIPTS = Path(__file__).resolve().parents[1] / "scripts" / "python"


def load(name, file):
    os.environ.setdefault("AGENTCALL_API_KEY", "test-key")
    spec = importlib.util.spec_from_file_location(name, SCRIPTS / file)
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return module


BRIDGES = [("agentcall_bridge_zoom_test", "bridge.py"), ("agentcall_bridge_visual_zoom_test", "bridge-visual.py")]


# ── A tiny fake API ──

class FakeAPI(BaseHTTPRequestHandler):
    requests = []
    replies = {}  # (method, path) -> (status, body)

    def _reply(self):
        FakeAPI.requests.append((self.command, self.path, self.headers.get("Authorization")))
        status, body = FakeAPI.replies.get((self.command, self.path), (404, {"error": "Zoom connection not found"}))
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    do_GET = do_POST = do_PUT = do_DELETE = _reply

    def log_message(self, *a):
        pass


@pytest.fixture
def api():
    FakeAPI.requests, FakeAPI.replies = [], {}
    srv = HTTPServer(("127.0.0.1", 0), FakeAPI)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{srv.server_address[1]}"
    srv.shutdown()


def run(script, args, url):
    env = dict(os.environ, AGENTCALL_API_URL=url, AGENTCALL_API_KEY="ak_test")
    p = subprocess.run([sys.executable, "-I", str(SCRIPTS / script), *args], capture_output=True, text=True, env=env, timeout=30)
    return p.returncode, json.loads(p.stdout.strip().splitlines()[-1]) if p.stdout.strip() else None


CONN = {"connection_id": "zc_a", "status": "active", "is_default": True, "zoom_name": "Alex Kim", "created_at": "2026-12-14T15:19:53Z"}


def test_zoom_connect_list_default_disconnect(api):
    FakeAPI.replies = {
        ("POST", "/v1/zoom/connect"): (201, {"url": "https://api.agentcall.dev/v1/zoom/connect/tok", "expires_at": "2026-12-14T15:29:19Z"}),
        ("GET", "/v1/zoom/connections"): (200, {"connections": [CONN]}),
        ("PUT", "/v1/zoom/connections/zc_a/default"): (200, {"connections": [CONN]}),
        ("DELETE", "/v1/zoom/connections/zc_a"): (200, {"connections": []}),
    }
    code, out = run("zoom.py", ["connect"], api)
    assert code == 0 and out["url"].endswith("/connect/tok")
    assert "within 10 minutes" in out["say_to_user"] and "in the meeting" in out["say_to_user"]
    code, out = run("zoom.py", ["list"], api)
    assert code == 0 and out["connections"][0]["zoom_name"] == "Alex Kim"
    assert run("zoom.py", ["default", "zc_a"], api)[0] == 0
    assert run("zoom.py", ["disconnect", "zc_a"], api)[0] == 0
    methods = [(m, p) for m, p, _ in FakeAPI.requests]
    assert methods == [("POST", "/v1/zoom/connect"), ("GET", "/v1/zoom/connections"),
                       ("PUT", "/v1/zoom/connections/zc_a/default"), ("DELETE", "/v1/zoom/connections/zc_a")]
    assert all(auth == "Bearer ak_test" for _, _, auth in FakeAPI.requests)


def test_zoom_errors_and_odd_ids(api):
    code, out = run("zoom.py", ["disconnect", "zc_gone"], api)
    assert code == 1 and out["event"] == "error" and out["status"] == 404 and "zoom.py list" in out["hint"]
    run("zoom.py", ["default", "zc/../x"], api)
    assert FakeAPI.requests[-1][1] == "/v1/zoom/connections/zc%2F..%2Fx/default"  # id is escaped


@pytest.mark.parametrize("name,file", BRIDGES)
def test_bridge_zoom_options(name, file):
    b = load(name, file)
    assert b.zoom_options("auto", "") is None  # backend default: auto + the default connection
    assert b.zoom_options("browser", "") == {"join_method": "browser"}
    assert b.zoom_options("auto", "zc_a, zc_b") == {"join_method": "auto", "connection_ids": ["zc_a", "zc_b"]}


@pytest.mark.parametrize("name,file", BRIDGES)
def test_bridge_zoom_events(name, file):
    b = load(name, file)
    ready = b.bot_ready_event({"event": "call.bot_ready", "call_id": "c1", "zoom_join_method": "obf",
                               "zoom_connection_id": "zc_a", "zoom_name": "Alex Kim"}, "c1")
    assert ready == {"event": "call.bot_ready", "call_id": "c1", "zoom_join_method": "obf", "zoom_name": "Alex Kim"}
    assert b.bot_ready_event({"event": "call.bot_ready"}, "c1") == {"event": "call.bot_ready", "call_id": "c1"}
    ended = b.call_ended_event({"event": "call.ended", "reason": "blocked", "error_code": "zoom_obf_user_left",
                                "message": "Everyone the agent joined for left."})
    assert ended == {"event": "call.ended", "reason": "blocked", "error_code": "zoom_obf_user_left",
                     "message": "Everyone the agent joined for left."}
    assert b.call_ended_event({"reason": "left"}) == {"event": "call.ended", "reason": "left"}


@pytest.mark.parametrize("name,file", BRIDGES)
def test_bridge_default_strategy_is_realtime(name, file, monkeypatch):
    b = load(name, file)
    assert b.default_strategy("") == "realtime"
    assert b.default_strategy("male.calm") == "realtime"
    assert b.default_strategy("af_heart") == "direct"  # old saved TTS voices keep working

    seen = {}

    async def fake_run_bridge(*args, **kwargs):
        seen.update(kwargs)

    monkeypatch.setattr(b, "run_bridge", fake_run_bridge)
    monkeypatch.setattr(sys, "argv", ["bridge", "https://zoom.us/j/1", "--zoom-join", "browser"])
    b.main()
    assert seen["realtime"] is not None and seen["collaborative"] is None
    assert seen["zoom"] == {"join_method": "browser"}

    seen.clear()
    monkeypatch.setattr(sys, "argv", ["bridge", "https://meet.google.com/abc-defg-hij", "--voice", "af_heart"])
    b.main()
    assert seen["realtime"] is None and seen["zoom"] is None

    seen.clear()
    monkeypatch.setattr(sys, "argv", ["bridge", "https://meet.google.com/abc-defg-hij", "--voice-strategy", "direct"])
    b.main()
    assert seen["realtime"] is None


def test_register_shows_server_reason(api, tmp_path):
    FakeAPI.replies = {("POST", "/v1/auth/email-otp/send"): (400, {
        "error": "sign-up with a '+' email address isn't supported — please use your main email address",
        "code": "plus_address_not_allowed"})}
    env = dict(os.environ, AGENTCALL_API_URL=api, HOME=str(tmp_path), USERPROFILE=str(tmp_path))
    p = subprocess.run([sys.executable, "-I", str(SCRIPTS / "register.py"), "send", "--email", "you+x@example.com"],
                       capture_output=True, text=True, env=env, timeout=30)
    out = json.loads(p.stdout.strip().splitlines()[-1])
    assert p.returncode == 1 and "'+' email address" in out["message"]
