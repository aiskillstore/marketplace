// Zoom helper (zoom.js), Zoom options + events helpers, realtime as the default
// strategy, and the register sign-up message. Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultStrategy, zoomOptions, botReadyEvent, callEndedEvent } from '../scripts/node/stdin-commands.js';

const NODE_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'node');

// A tiny fake API: replies[`${method} ${path}`] = [status, body].
function fakeAPI(replies) {
  const seen = [];
  const srv = http.createServer((req, res) => {
    seen.push([req.method, req.url, req.headers.authorization]);
    const [status, body] = replies[`${req.method} ${req.url}`] || [404, { error: 'Zoom connection not found' }];
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
  });
  return new Promise((resolve) => srv.listen(0, '127.0.0.1', () => resolve({ srv, seen, url: `http://127.0.0.1:${srv.address().port}` })));
}

function run(script, args, env) {
  return new Promise((resolve) => {
    execFile(process.execPath, [join(NODE_DIR, script), ...args], { env: { ...process.env, ...env }, timeout: 30000 }, (err, stdout) => {
      const lines = stdout.trim().split('\n');
      resolve({ code: err ? err.code : 0, out: stdout.trim() ? JSON.parse(lines[lines.length - 1]) : null });
    });
  });
}

const CONN = { connection_id: 'zc_a', status: 'active', is_default: true, zoom_name: 'Alex Kim' };

test('zoom.js connect / list / default / disconnect', async () => {
  const api = await fakeAPI({
    'POST /v1/zoom/connect': [201, { url: 'https://api.agentcall.dev/v1/zoom/connect/tok', expires_at: 'x' }],
    'GET /v1/zoom/connections': [200, { connections: [CONN] }],
    'PUT /v1/zoom/connections/zc_a/default': [200, { connections: [CONN] }],
    'DELETE /v1/zoom/connections/zc_a': [200, { connections: [] }],
  });
  const env = { AGENTCALL_API_URL: api.url, AGENTCALL_API_KEY: 'ak_test' };
  try {
    let r = await run('zoom.js', ['connect'], env);
    assert.equal(r.code, 0);
    assert.ok(r.out.url.endsWith('/connect/tok'));
    assert.match(r.out.say_to_user, /within 10 minutes/);
    assert.match(r.out.say_to_user, /in the meeting/);
    r = await run('zoom.js', ['list'], env);
    assert.equal(r.out.connections[0].zoom_name, 'Alex Kim');
    assert.equal((await run('zoom.js', ['default', 'zc_a'], env)).code, 0);
    assert.equal((await run('zoom.js', ['disconnect', 'zc_a'], env)).code, 0);
    r = await run('zoom.js', ['disconnect', 'zc_gone'], env);
    assert.equal(r.code, 1);
    assert.equal(r.out.status, 404);
    assert.match(r.out.hint, /zoom\.js list/);
    assert.deepEqual(api.seen.slice(0, 4).map(([m, p]) => `${m} ${p}`), [
      'POST /v1/zoom/connect', 'GET /v1/zoom/connections',
      'PUT /v1/zoom/connections/zc_a/default', 'DELETE /v1/zoom/connections/zc_a']);
    assert.ok(api.seen.every(([, , auth]) => auth === 'Bearer ak_test'));
  } finally {
    api.srv.close();
  }
});

test('zoom options from the bridge flags', () => {
  assert.equal(zoomOptions('auto', ''), null); // backend default: auto + the default connection
  assert.deepEqual(zoomOptions('browser', ''), { join_method: 'browser' });
  assert.deepEqual(zoomOptions('auto', 'zc_a, zc_b'), { join_method: 'auto', connection_ids: ['zc_a', 'zc_b'] });
});

test('zoom fields on call.bot_ready and call.ended', () => {
  assert.deepEqual(botReadyEvent({ zoom_join_method: 'obf', zoom_connection_id: 'zc_a', zoom_name: 'Alex Kim' }, 'c1'),
    { event: 'call.bot_ready', call_id: 'c1', zoom_join_method: 'obf', zoom_name: 'Alex Kim' });
  assert.deepEqual(botReadyEvent({}, 'c1'), { event: 'call.bot_ready', call_id: 'c1' });
  assert.deepEqual(callEndedEvent({ reason: 'blocked', error_code: 'zoom_obf_user_left', message: 'm' }),
    { event: 'call.ended', reason: 'blocked', error_code: 'zoom_obf_user_left', message: 'm' });
  assert.deepEqual(callEndedEvent({ reason: 'left' }), { event: 'call.ended', reason: 'left' });
});

test('realtime is the default strategy; a direct TTS voice keeps direct', () => {
  assert.equal(defaultStrategy(''), 'realtime');
  assert.equal(defaultStrategy('male.calm'), 'realtime');
  assert.equal(defaultStrategy('af_heart'), 'direct');
});

test('register.js shows the server reason for a refused sign-up', async () => {
  const api = await fakeAPI({ 'POST /v1/auth/email-otp/send': [400, {
    error: "sign-up with a '+' email address isn't supported — please use your main email address" }] });
  const fakeHome = mkdtempSync(join(tmpdir(), 'ac-'));
  try {
    const r = await run('register.js', ['send', '--email', 'you+x@example.com'],
      { AGENTCALL_API_URL: api.url, HOME: fakeHome, USERPROFILE: fakeHome });
    assert.equal(r.code, 1);
    assert.match(r.out.message, /'\+' email address/);
  } finally {
    api.srv.close();
    rmSync(fakeHome, { recursive: true, force: true });
  }
});
