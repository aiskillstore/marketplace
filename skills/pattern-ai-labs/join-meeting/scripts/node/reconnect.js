/**
 * Coming back after a network drop (shared by the bridges, join.js and tunnel.js).
 *
 * A network drop does not end the call: the bot stays in the meeting. So the
 * scripts keep trying to come back until AgentCall says the call has ended.
 * "Can't reach AgentCall" is never taken as "the call is over".
 */

import WebSocket from 'ws';

// Waits between reconnect attempts (seconds); the last one repeats until the call has ended.
export const RETRY_DELAYS = [1, 2, 4, 8, 15];

export function retryDelay(attempt) {
  return RETRY_DELAYS[Math.min(attempt, RETRY_DELAYS.length - 1)];
}

// Log the first attempts, then about every 5 minutes (a long outage must not flood stderr).
export function logRetry(attempt) {
  return attempt < 5 || attempt % 20 === 0;
}

// Sleeps `seconds`, or less if isDone() becomes true. Resolves to isDone().
export async function sleepUnlessDone(seconds, isDone) {
  const end = Date.now() + seconds * 1000;
  while (!isDone() && Date.now() < end) {
    await new Promise((r) => setTimeout(r, Math.min(500, end - Date.now())));
  }
  return isDone();
}

// Opens a WebSocket; rejects if it fails (err.status = HTTP status of a refused handshake).
// onMessage is attached at once, so a message that comes together with the connection is not missed.
export function openSocket(uri, onMessage) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(uri, { handshakeTimeout: 10000 });
    if (onMessage) ws.on('message', onMessage);
    ws.once('open', () => resolve(ws));
    ws.on('error', reject); // stays attached: an 'error' without a listener would end the process
    ws.once('unexpected-response', (req, res) => {
      res.resume();
      req.destroy();
      reject(Object.assign(new Error(`unexpected server response: ${res.statusCode}`), { status: res.statusCode }));
    });
  });
}

// Pings every intervalMs and closes a connection that stopped answering, so a
// dead network is noticed ('close' fires) instead of looking open for minutes.
export function keepAlive(ws, intervalMs = 20000) {
  let answered = true;
  ws.on('pong', () => { answered = true; });
  const timer = setInterval(() => {
    if (ws.readyState !== WebSocket.OPEN) return;
    if (!answered) { ws.terminate(); return; }
    answered = false;
    ws.ping();
  }, intervalMs);
  ws.on('close', () => clearInterval(timer));
}

// True if the other side answers a ping. Right after a network drop a dead
// connection can still look open, and whatever is sent on it is lost.
export function socketAnswers(ws, timeoutMs = 5000) {
  return new Promise((resolve) => {
    if (!ws || ws.readyState !== WebSocket.OPEN) { resolve(false); return; }
    const finish = (ok) => { clearTimeout(timer); ws.off('pong', onPong); resolve(ok); };
    const onPong = () => finish(true);
    const timer = setTimeout(() => finish(false), timeoutMs);
    ws.on('pong', onPong);
    ws.ping();
  });
}

// Is the call still on? reason 'api_unreachable' = we don't know.
export async function checkCallActive(apiBase, apiKey, callId) {
  try {
    const resp = await fetch(`${apiBase}/v1/calls/${callId}`, {
      headers: { Authorization: `Bearer ${apiKey}` }, signal: AbortSignal.timeout(10000),
    });
    if (resp.status === 404) return { active: false, reason: 'call_not_found' };
    if (resp.status === 401 || resp.status === 403) return { active: false, reason: 'unauthorized' };
    if (resp.status !== 200) return { active: false, reason: 'api_unreachable' };
    const data = await resp.json();
    if (data.status === 'ended' || data.status === 'error') {
      return { active: false, reason: data.end_reason || data.status };
    }
    return { active: true, reason: '' };
  } catch {
    return { active: false, reason: 'api_unreachable' };
  }
}

// After "leave". The bot normally leaves at once (up to 15 s if chat is still waiting), but the command is lost if
// we were offline or the bot wasn't connected yet, and an open call costs money: then we end it ourselves.
export async function makeSureCallEnded({ apiBase, apiKey, callId, log }) {
  for (let waited = 0, attempt = 0; ;) {
    const { active, reason } = await checkCallActive(apiBase, apiKey, callId);
    if (!active && reason !== 'api_unreachable') return;
    if (active && waited >= 20) {
      try {
        await fetch(`${apiBase}/v1/calls/${callId}`, {
          method: 'DELETE', headers: { Authorization: `Bearer ${apiKey}` }, signal: AbortSignal.timeout(10000),
        });
      } catch (e) {
        log(`Ending the call failed: ${e.message}`);
      }
    }
    if (!active && logRetry(attempt)) log("Can't reach AgentCall to end the call, trying again...");
    const delay = active ? 1 : retryDelay(attempt++);
    waited += delay;
    await sleepUnlessDone(delay, () => false);
  }
}

// Reconnects the call's WebSocket, retrying until it works (returns the socket)
// or the call has ended / the agent asked to leave (returns null).
export async function reconnectCall({ apiBase, apiKey, callId, isDone, log, onMessage }) {
  const wsBase = apiBase.replace('https://', 'wss://').replace('http://', 'ws://');
  for (let attempt = 0; ; attempt++) {
    const delay = retryDelay(attempt);
    if (logRetry(attempt)) log(`WebSocket reconnecting in ${delay}s (attempt ${attempt + 1})...`);
    if (await sleepUnlessDone(delay, isDone)) return null;
    const { active, reason } = await checkCallActive(apiBase, apiKey, callId);
    if (!active) {
      if (reason === 'api_unreachable') continue;
      log(`Call no longer active: ${reason}`);
      return null;
    }
    try {
      const ws = await openSocket(`${wsBase}/v1/calls/${callId}/ws?api_key=${apiKey}`, onMessage);
      log('WebSocket reconnected successfully');
      return ws;
    } catch (e) {
      if (e.status === 404 || e.status === 410) { // no live session for this call any more
        log('Call no longer active: session_gone');
        return null;
      }
      if (logRetry(attempt)) log(`Reconnect attempt ${attempt + 1} failed: ${e.message}`);
    }
  }
}
