/**
 * Tunnel client — proxies HTTP/WS from AgentCall to localhost.
 */

import http from 'http';
import { keepAlive, logRetry, openSocket, retryDelay, sleepUnlessDone } from './reconnect.js';

// Request headers never forwarded to the local server: connection-scoped, or
// describing the body as it was before the tunnel re-encoded it.
const SKIP_REQUEST_HEADERS = new Set(['host', 'content-length', 'connection', 'keep-alive',
  'transfer-encoding', 'te', 'trailer', 'upgrade', 'proxy-authorization', 'proxy-authenticate']);

// Path inside the local server for /ui, /ui/... or /ui?...; null if it only looks similar (/ui@x, /ui5).
export function stripPrefix(path, prefix) {
  if (!path.startsWith(prefix)) return null;
  const rest = path.slice(prefix.length);
  if (rest === '' || rest[0] === '?') return `/${rest}`;
  return rest[0] === '/' ? rest : null;
}

// The tunnel sends paths decoded ("/my photo.png"), but Node only takes encoded ones.
export function encodePath(path) {
  return path.replace(/[^\x21-\x7e]+/g, encodeURIComponent).replace(/%(?![0-9a-fA-F]{2})/g, '%25').replace(/#/g, '%23');
}

function requestOnce(options, body) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('error', reject);
      res.on('end', () => {
        const headers = {};
        for (const [k, v] of Object.entries(res.headers)) headers[k] = Array.isArray(v) ? v[0] : v;
        resolve({ status: res.statusCode, headers, body: Buffer.concat(chunks) }); // bytes as sent (Node does not decompress)
      });
    });
    req.on('error', reject);
    req.end(body || undefined); // in one go, so Node sends the length
  });
}

// Asks the local server. Redirects are followed on that server only; the browser handles the rest.
export async function fetchLocal({ port, path, method, headers, body }) {
  if (!port) throw new Error('no page is served here');
  const signal = AbortSignal.timeout(30000); // AgentCall gives up on a page request after 30 s too
  for (let i = 0; i < 5; i++) {
    // localhost can be 127.0.0.1 or ::1: autoSelectFamily tries both
    const res = await requestOnce({ hostname: 'localhost', port, path, method, headers, signal, autoSelectFamily: true }, body);
    const { location } = res.headers;
    if (!location || ![301, 302, 303, 307, 308].includes(res.status)) return res;
    const from = new URL(path, `http://localhost:${port}`);
    let target;
    try { target = new URL(location, from); } catch { return res; }
    const here = ['localhost', '127.0.0.1', '[::1]'].includes(target.hostname);
    if (!here || target.port !== from.port || target.protocol !== from.protocol) return res;
    path = target.pathname + target.search;
    if (method !== 'HEAD' && res.status <= 303) { method = 'GET'; body = null; } // like a browser after a form
  }
  throw new Error('too many redirects');
}

export class TunnelClient {
  constructor(tunnelWSURL, tunnelId, tunnelAccessKey, localPort = 3000, screensharePort = 0) {
    this.tunnelWSURL = tunnelWSURL;
    this.tunnelId = tunnelId;
    this.tunnelAccessKey = tunnelAccessKey;
    this.localPort = localPort;
    this.screensharePort = screensharePort;
    this.ws = null;
    this.running = false;
    this._attempt = 0; // reconnect attempts since the tunnel was last stable
  }

  // Connects and registers. After a drop it reconnects by itself until close().
  // Rejects if the first attempt fails; reconnect() keeps trying.
  async connect() {
    this.running = true;
    await this._open();
  }

  async _open() {
    const ws = await openSocket(this.tunnelWSURL);
    this.ws = ws;
    ws.on('message', (data) => {
      let msg;
      try { msg = JSON.parse(data.toString()); } catch { return; }
      this._handleMessage(msg);
    });
    // Stable again after 30 s: the next drop starts with short waits.
    const stable = setTimeout(() => { this._attempt = 0; }, 30000);
    ws.on('close', () => {
      clearTimeout(stable);
      if (!this.running) return;
      if (this._attempt === 0) console.error('[tunnel] disconnected, reconnecting...');
      this.reconnect();
    });
    keepAlive(ws);
    ws.send(JSON.stringify({
      type: 'tunnel.register',
      payload: {
        tunnel_id: this.tunnelId,
        tunnel_access_key: this.tunnelAccessKey,
        // Bodies travel as base64 both ways (binary-safe).
        capabilities: ['binary_bodies'],
      },
    }));
    console.error(`[tunnel] connected: ${this.tunnelId}`);
  }

  _handleMessage(msg) {
    const type = msg.type;

    if (type === 'http.request') {
      this._handleHTTPRequest(msg.payload || msg);
    } else if (type === 'tunnel.error' && logRetry(this._attempt)) {
      console.error(`[tunnel] server error: ${msg.message || 'unknown'}`);
    }
  }

  _handleHTTPRequest(payload) {
    const requestId = payload.request_id;
    const method = payload.method || 'GET';
    // The page is .../ui/ and a shared screen .../screenshare/: strip the prefix so
    // the local server sees /<path>, and pick its port.
    const rawPath = payload.path || '/';
    const shared = this.screensharePort ? stripPrefix(rawPath, '/screenshare') : null;
    const path = encodePath(shared ?? stripPrefix(rawPath, '/ui') ?? rawPath);
    const headers = {};
    for (const [k, v] of Object.entries(payload.headers || {})) {
      if (!SKIP_REQUEST_HEADERS.has(k.toLowerCase())) headers[k] = v;
    }
    // The tunnel always sends request bodies as base64. body_encoding="base64"
    // marks a server that also accepts base64 responses (binary-safe); an
    // older server gets the legacy text format.
    const binary = payload.body_encoding === 'base64';

    const reqBody = payload.body ? Buffer.from(payload.body, binary ? 'base64' : 'utf8') : null;

    const send = (out) => {
      if (this.ws?.readyState !== 1) return; // the tunnel dropped meanwhile; the page asks again
      this.ws.send(JSON.stringify({ type: 'http.response', request_id: requestId, payload: { request_id: requestId, ...out } }));
    };
    fetchLocal({ port: shared ? this.screensharePort : this.localPort, path, method, headers, body: reqBody }).then(({ status, headers: respHeaders, body }) => {
      send(binary
        ? { status, headers: respHeaders, body: body.toString('base64'), body_encoding: 'base64' }
        : { status, headers: respHeaders, body: body.toString() });
    }, (err) => send({ status: 502, headers: { 'Content-Type': 'text/plain' }, body: `Local server error: ${err.message}` }));
  }

  // Keeps trying until the tunnel is back or close() is called.
  async reconnect() {
    while (this.running) {
      const delay = retryDelay(this._attempt);
      const log = logRetry(this._attempt);
      this._attempt++;
      if (await sleepUnlessDone(delay, () => !this.running)) return;
      try {
        await this._open();
        return;
      } catch (e) {
        if (log) console.error(`[tunnel] reconnect failed: ${e.message}`);
      }
    }
  }

  close() {
    this.running = false;
    if (this.ws) this.ws.close();
  }
}
