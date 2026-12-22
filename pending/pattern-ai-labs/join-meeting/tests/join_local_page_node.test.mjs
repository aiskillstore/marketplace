// join.js with a page on this computer: a new call opens the tunnel, and a restart
// (which has no tunnel key) says that the page is lost. Before 1.1.30 both crashed.
// Run: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const { WebSocketServer } = createRequire(join(ROOT, 'scripts', 'node', 'package.json'))('ws');

// A small stand-in for the API. The call ends when it receives meeting.leave.
async function runJoin({ savedCall = false, args = [] } = {}) {
  const tmp = mkdtempSync(join(tmpdir(), 'agentcall-page-'));
  if (savedCall) {
    writeFileSync(join(tmp, '.agentcall-state.json'),
      JSON.stringify({ call_id: 'call_test', created_at: new Date().toISOString() }));
  }
  const registered = [];
  const wss = new WebSocketServer({ noServer: true });
  const server = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify(req.method === 'POST'
      ? { call_id: 'call_test', status: 'waiting_for_tunnel', tunnel_id: 'tid', tunnel_access_key: 'tkey' }
      : { call_id: 'call_test', status: 'bot_ready' }));
  });
  server.on('upgrade', (req, socket, head) => wss.handleUpgrade(req, socket, head, (ws) => {
    const tunnel = req.url.startsWith('/internal/tunnel/connect');
    if (!tunnel) ws.send(JSON.stringify({ event: 'call.state', status: 'bot_ready' }));
    ws.on('message', (data) => {
      const msg = JSON.parse(data.toString());
      if (tunnel) registered.push(msg.payload);
      else if (msg.type === 'meeting.leave') ws.send(JSON.stringify({ event: 'call.ended', reason: 'left' }));
    });
  }));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));

  const child = spawn(process.execPath, [
    join(ROOT, 'scripts', 'node', 'join.js'), 'https://meet.google.com/abc-defg-hij',
    '--mode', 'webpage-av', '--voice-strategy', 'direct',
    '--api-url', `http://127.0.0.1:${server.address().port}`, ...args,
  ], { cwd: tmp, env: { ...process.env, AGENTCALL_API_KEY: 'test-key', HOME: tmp } });
  let out = '';
  let err = '';
  let left = false;
  child.stderr.on('data', chunk => { err += chunk; });
  child.stdout.on('data', chunk => {
    out += chunk;
    // Leave as soon as the agent has what it needs, like an agent that follows the message.
    if (!left && (savedCall && !args.length ? out.includes('tunnel.error') : out.includes('call.state'))) {
      left = true;
      child.stdin.write('{"type": "meeting.leave"}\n');
    }
  });
  const timer = setTimeout(() => child.kill('SIGKILL'), 15000);
  const code = await new Promise(resolve => child.once('close', resolve));
  clearTimeout(timer);
  for (const ws of wss.clients) ws.terminate();
  server.closeAllConnections?.();
  await new Promise(resolve => server.close(resolve));
  rmSync(tmp, { recursive: true, force: true });
  return { code, err, registered, events: out.trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) };
}

test('a new call with a local page opens the tunnel', async () => {
  const { code, err, registered, events } = await runJoin();
  assert.equal(code, 0, err);
  assert.deepEqual(registered.map(r => [r.tunnel_id, r.tunnel_access_key]), [['tid', 'tkey']]);
  assert.ok(!events.some(e => e.event === 'tunnel.error'));
});

test('a restart with a local page says that the page is lost, and the call can be ended', async () => {
  const { code, err, registered, events } = await runJoin({ savedCall: true });
  assert.equal(code, 0, err);
  assert.equal(registered.length, 0);
  const lost = events.filter(e => e.event === 'tunnel.error');
  assert.equal(lost.length, 1);
  assert.match(lost[0].message, /can't be reconnected.*meeting\.leave.*start a new one/);
  assert.equal(events.at(-1).event, 'call.ended');
});

test('a restart with a public page has nothing to reconnect and says nothing', async () => {
  const { code, err, events } = await runJoin({ savedCall: true, args: ['--webpage-url', 'https://example.com/'] });
  assert.equal(code, 0, err);
  assert.ok(!events.some(e => e.event === 'tunnel.error'));
});
