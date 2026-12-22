"""Tunnel client — proxies HTTP/WS requests from AgentCall to localhost.

IMPORTANT: The tunnel_access_key parameter is the per-call credential returned
in the create call response (field: tunnel_access_key). Do NOT use your
AGENTCALL_API_KEY here — that is for API authentication, not tunnel auth.
"""

import asyncio
import base64
import json
import logging
from typing import Any, Optional
from urllib.parse import urljoin, urlsplit, urlunsplit

import aiohttp
import websockets
from websockets.protocol import State as _WSState

from reconnect import log_retry, retry_delay


def _ws_is_open(ws) -> bool:
    """True while a websockets connection is open. websockets >= 14 returns a
    ClientConnection, which has no `.closed`; `.state` works on 12 through 17."""
    return ws is not None and getattr(ws, "state", None) is _WSState.OPEN

logger = logging.getLogger(__name__)

# Request headers never forwarded to the local server: connection-scoped, or
# describing the body as it was before the tunnel re-encoded it.
_SKIP_REQUEST_HEADERS = {"host", "content-length", "connection", "keep-alive", "transfer-encoding",
                         "te", "trailer", "upgrade", "proxy-authorization", "proxy-authenticate"}


# AgentCall gives up on a page request after 30 s too.
_LOCAL_TIMEOUT = aiohttp.ClientTimeout(total=30)


def _decode_request_body(payload: dict) -> bytes:
    """Request body bytes. The tunnel always sends base64; the server marks it
    with body_encoding="base64" for clients that announce "binary_bodies"."""
    body = payload.get("body", "") or ""
    if payload.get("body_encoding") == "base64":
        return base64.b64decode(body)
    return body.encode()


def _forward_headers(headers: dict) -> dict:
    return {k: v for k, v in (headers or {}).items() if k.lower() not in _SKIP_REQUEST_HEADERS}


def _strip_prefix(path: str, prefix: str) -> Optional[str]:
    """Path inside the local server for /ui, /ui/... or /ui?...; None if it only looks similar (/ui@x, /ui5)."""
    if path == prefix or path[len(prefix):len(prefix) + 1] in ("/", "?") and path.startswith(prefix):
        rest = path[len(prefix):]
        return rest if rest.startswith("/") else "/" + rest
    return None


def _next_on_same_server(resp, url) -> Optional[str]:
    """Where a redirect leads, if it stays on the same local server; None = let the browser handle it."""
    location = resp.headers.get("Location", "")
    if resp.status not in (301, 302, 303, 307, 308) or not location:
        return None
    here, to = urlsplit(url), urlsplit(urljoin(url, location))
    if to.scheme != here.scheme or to.port != here.port or to.hostname not in ("localhost", "127.0.0.1", "::1"):
        return None
    return urlunsplit((here.scheme, here.netloc, to.path or "/", to.query, ""))


async def _fetch_local(session, method: str, url: str, headers: dict, body):
    """Response of the local server. Redirects are followed on that server only."""
    for _ in range(5):
        resp = await session.request(method, url, headers=headers, data=body if body else None, allow_redirects=False)
        target = _next_on_same_server(resp, url)
        if not target:
            return resp
        resp.release()
        url = target
        if method != "HEAD" and resp.status in (301, 302, 303):  # like a browser after a form
            method, body = "GET", None
    raise ValueError("too many redirects")


class TunnelClient:
    """Connects to AgentCall tunnel server and forwards requests to localhost."""

    def __init__(self, tunnel_ws_url: str, tunnel_id: str, tunnel_access_key: str,
                 local_port: int = 3000, screenshare_port: int = 0):
        self.tunnel_ws_url = tunnel_ws_url
        self.tunnel_id = tunnel_id
        self.tunnel_access_key = tunnel_access_key
        self.local_port = local_port
        self.screenshare_port = screenshare_port
        self._ws: Optional[Any] = None
        self._running = False
        self._attempt = 0  # reconnect attempts since the tunnel was last stable

    async def connect(self):
        """Connect to the tunnel server and start proxying. After a drop it reconnects by
        itself until close(). Raises if the first attempt fails; reconnect() keeps trying."""
        self._running = True
        await self._open()

    async def _open(self):
        ws = await websockets.connect(self.tunnel_ws_url)
        self._ws = ws

        # Register with tunnel_access_key (NOT the API key).
        await ws.send(json.dumps({
            "type": "tunnel.register",
            "payload": {
                "tunnel_id": self.tunnel_id,
                "tunnel_access_key": self.tunnel_access_key,
                # Bodies travel as base64 both ways (binary-safe).
                "capabilities": ["binary_bodies"],
            },
        }))

        logger.info(f"Tunnel client connected: {self.tunnel_id}")

        asyncio.create_task(self._read_loop(ws))
        asyncio.create_task(self._mark_stable(ws))

    async def _read_loop(self, ws):
        """Read messages from tunnel server and proxy to localhost."""
        try:
            async for message in ws:
                msg = json.loads(message)
                msg_type = msg.get("type", "")

                if msg_type == "http.request":
                    asyncio.create_task(self._handle_http_request(msg))
                elif msg_type == "ws.open":
                    asyncio.create_task(self._handle_ws_open(msg))
                elif msg_type == "tunnel.error":
                    if log_retry(self._attempt):
                        logger.error(f"Tunnel server error: {msg.get('message', 'unknown')}")
        except websockets.ConnectionClosed:
            pass
        if self._running:
            if self._attempt == 0:
                logger.warning("Tunnel connection lost, reconnecting...")
            await self.reconnect()

    def _resolve_local_url(self, path: str, scheme: str = "http") -> str:
        """Route request to the correct local port based on path prefix.

        Path-based routing:
          /screenshare/...  →  localhost:{screenshare_port}/...
          /ui/...           →  localhost:{local_port}/...
          /...              →  localhost:{local_port}/...  (default)
        """
        shared = _strip_prefix(path, "/screenshare")
        if shared and self.screenshare_port:
            return f"{scheme}://localhost:{self.screenshare_port}{shared}"
        if not self.local_port:
            return ""  # a public page: only the shared screen comes from here
        return f"{scheme}://localhost:{self.local_port}{_strip_prefix(path, '/ui') or '/' + path.lstrip('/')}"

    async def _handle_http_request(self, msg: dict):
        """Forward HTTP request to localhost and return response."""
        payload = msg.get("payload", msg)
        request_id = payload.get("request_id", msg.get("request_id", ""))
        method = payload.get("method", "GET")
        path = payload.get("path", "/")
        headers = _forward_headers(payload.get("headers", {}))
        body = _decode_request_body(payload)

        local_url = self._resolve_local_url(path)

        try:
            # Binary mode: auto_decompress=False passes the local server's bytes
            # through untouched, so Content-Encoding stays true for the browser.
            # The server marks requests with body_encoding="base64" when it
            # accepts base64 responses; an older server gets the legacy text.
            if not local_url:
                raise ValueError("no page is served here")
            binary = payload.get("body_encoding") == "base64"
            async with aiohttp.ClientSession(auto_decompress=not binary, timeout=_LOCAL_TIMEOUT) as session:
                async with await _fetch_local(session, method, local_url, headers, body) as resp:
                    resp_headers = {k: v for k, v in resp.headers.items()}
                    out = {"request_id": request_id, "status": resp.status, "headers": resp_headers}
                    if binary:
                        out["body"] = base64.b64encode(await resp.read()).decode()
                        out["body_encoding"] = "base64"
                    else:
                        out["body"] = await resp.text()

                    response = {
                        "type": "http.response",
                        "request_id": request_id,
                        "payload": out,
                    }
                    await self._ws.send(json.dumps(response))
        except Exception as e:
            response = {
                "type": "http.response",
                "request_id": request_id,
                "payload": {
                    "request_id": request_id,
                    "status": 502,
                    "headers": {"Content-Type": "text/plain"},
                    "body": f"Local server error: {e}",
                },
            }
            try:
                await self._ws.send(json.dumps(response))
            except websockets.ConnectionClosed:
                pass  # the tunnel dropped meanwhile; the page asks again

    async def _handle_ws_open(self, msg: dict):
        """Forward WebSocket connection to localhost."""
        payload = msg.get("payload", msg)
        request_id = payload.get("request_id", "")
        path = payload.get("path", "/ws")

        local_ws_url = self._resolve_local_url(path, scheme="ws")
        try:
            local_ws = await websockets.connect(local_ws_url)
            asyncio.create_task(self._proxy_ws(request_id, local_ws))
        except Exception as e:
            logger.warning(f"Failed to connect local WS: {e}")

    async def _proxy_ws(self, request_id: str, local_ws):
        """Proxy WS messages between tunnel server and local WS."""
        try:
            async for message in local_ws:
                # Forward local → tunnel server.
                await self._ws.send(json.dumps({
                    "type": "ws.message",
                    "request_id": request_id,
                    "payload": {
                        "request_id": request_id,
                        "data": message if isinstance(message, str) else message.decode(),
                        "binary": isinstance(message, bytes),
                    },
                }))
        except Exception:
            pass
        finally:
            await local_ws.close()

    async def _mark_stable(self, ws):
        """Stable again after 30 s: the next drop starts with short waits. (websockets sends the pings.)"""
        await asyncio.sleep(30)
        if _ws_is_open(ws):
            self._attempt = 0

    async def reconnect(self):
        """Keep trying until the tunnel is back or close() is called."""
        while self._running:
            delay = retry_delay(self._attempt)
            log = log_retry(self._attempt)
            self._attempt += 1
            await asyncio.sleep(delay)
            if not self._running:
                return
            try:
                await self._open()
                return
            except Exception as e:
                if log:
                    logger.warning(f"Tunnel reconnect failed: {e}")

    async def close(self):
        """Close the tunnel connection."""
        self._running = False
        if self._ws:
            await self._ws.close()
