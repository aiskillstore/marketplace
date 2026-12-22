#!/usr/bin/env python3
"""Connect the user's Zoom account so the bot joins Zoom meetings on their behalf.

Zero third-party deps (stdlib only).

Zoom lets a bot in reliably when it joins on behalf of a connected person who is in
the meeting, signed in to the Zoom account they connected. If they leave, the bot
leaves too (it waits 5 minutes for them to come back). Connect once; every Zoom call
then uses the default connection unless the bridge names others (--zoom-connections)
or says the user won't attend (--zoom-join browser).

Subcommands (each prints the JSON response to stdout; exit 1 on an error):
  connect                 -> a link for the user: open within 10 minutes (works once), approve on Zoom
  list                    -> connected Zoom accounts: zoom_name, connection_id, is_default, status
  default <connection_id> -> make one the default
  disconnect <connection_id> -> disconnect one (also removes the app's access in Zoom)

Reads the API key from AGENTCALL_API_KEY or ~/.agentcall/config.json, and the
API URL from AGENTCALL_API_URL, the config, or https://api.agentcall.dev.
"""

import argparse
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

CONFIG_PATH = Path.home() / ".agentcall" / "config.json"
DEFAULT_API_URL = "https://api.agentcall.dev"

# What the agent tells the user with the connect link.
SAY_TO_USER = ("Open this link within 10 minutes and approve on Zoom. I'll then join Zoom meetings on your "
               "behalf; you need to be in the meeting, signed in to that Zoom account.")

# Short explanations for the errors the Zoom API returns.
HINTS = {
    400: "invalid request",
    401: "API key not valid",
    404: "no such active Zoom connection (see: zoom.py list)",
    429: "too many connect links; try again later",
    503: "Zoom connect is temporarily unavailable; try again in a few minutes",
}


def _config() -> dict:
    if CONFIG_PATH.exists():
        try:
            return json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
        except (ValueError, OSError):
            pass
    return {}


def api_url() -> str:
    """Resolve the API base URL: env var, then config, then the public default."""
    return os.environ.get("AGENTCALL_API_URL") or _config().get("api_url") or DEFAULT_API_URL


def api_key() -> str:
    """Resolve the API key: env var, then config."""
    return os.environ.get("AGENTCALL_API_KEY") or _config().get("api_key") or ""


def request(method: str, path: str):
    """Send a request, return (status_code, parsed_body). status 0 = network error."""
    req = urllib.request.Request(f"{api_url()}{path}", data=b"" if method in ("POST", "PUT") else None, method=method)
    req.add_header("Authorization", f"Bearer {api_key()}")
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.status, json.loads(resp.read() or "null")
    except urllib.error.HTTPError as e:
        raw = e.read() or b""
        try:
            return e.code, json.loads(raw)
        except Exception:
            return e.code, {"error": raw.decode(errors="replace").strip()}
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        return 0, {"error": str(e)}


def finish(status: int, body):
    if 200 <= status < 300:
        print(json.dumps(body), flush=True)
        sys.exit(0)
    message = body.get("error", "") if isinstance(body, dict) else str(body)
    out = {"event": "error", "status": status, "message": message or HINTS.get(status, "request failed")}
    if status in HINTS:
        out["hint"] = HINTS[status]
    print(json.dumps(out), flush=True)
    sys.exit(1)


def main():
    p = argparse.ArgumentParser(
        description="Connect Zoom accounts so the bot joins Zoom meetings on the user's behalf.")
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("connect", help="get a one-time link for the user (10 minutes)")
    sub.add_parser("list", help="list connected Zoom accounts")
    d = sub.add_parser("default", help="make a connection the default")
    d.add_argument("connection_id")
    x = sub.add_parser("disconnect", help="disconnect a Zoom account")
    x.add_argument("connection_id")
    args = p.parse_args()

    if not api_key():
        finish(0, {"error": "API key not found. Set AGENTCALL_API_KEY or save it to ~/.agentcall/config.json"})

    if args.cmd == "connect":
        status, body = request("POST", "/v1/zoom/connect")
        if 200 <= status < 300 and isinstance(body, dict):
            body["say_to_user"] = SAY_TO_USER
        finish(status, body)
    elif args.cmd == "list":
        finish(*request("GET", "/v1/zoom/connections"))
    else:
        cid = urllib.parse.quote(args.connection_id.strip(), safe="")
        if args.cmd == "default":
            finish(*request("PUT", f"/v1/zoom/connections/{cid}/default"))
        finish(*request("DELETE", f"/v1/zoom/connections/{cid}"))


if __name__ == "__main__":
    main()
