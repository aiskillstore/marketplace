// join.js transcription defaults and flags: Node must match Python and SKILL.md.
// Run: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MEET = 'https://meet.google.com/abc-defg-hij';

async function createCallBody(strategy, extra = []) {
  const tmp = mkdtempSync(join(tmpdir(), 'agentcall-join-'));
  let body;
  const server = createServer((req, res) => {
    let data = '';
    req.on('data', chunk => { data += chunk; });
    req.on('end', () => {
      if (req.method === 'POST' && req.url === '/v1/calls') {
        body = JSON.parse(data);
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ call_id: 'call_test' }));
      } else {
        res.writeHead(404);
        res.end();
      }
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const child = spawn(process.execPath, [
    join(ROOT, 'scripts', 'node', 'join.js'), MEET,
    '--voice-strategy', strategy,
    '--api-url', `http://127.0.0.1:${port}`,
    ...extra,
  ], {
    cwd: tmp,
    env: { ...process.env, AGENTCALL_API_KEY: 'test-key', HOME: tmp },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const stderr = [];
  child.stderr.on('data', chunk => stderr.push(chunk));
  try {
    const deadline = Date.now() + 5000;
    while (!body && Date.now() < deadline) {
      if (child.exitCode !== null) break;
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    if (!body) throw new Error(`join.js did not create a call: ${Buffer.concat(stderr)}`);
    return body;
  } finally {
    if (child.exitCode === null && child.signalCode === null) {
      const exited = new Promise(resolve => child.once('exit', resolve));
      child.kill('SIGTERM');
      await exited;
    }
    server.closeAllConnections?.();
    server.close();
    rmSync(tmp, { recursive: true, force: true });
  }
}

test('join.js sends transcription on by default for direct and collaborative calls', async () => {
  for (const strategy of ['direct', 'collaborative']) {
    const body = await createCallBody(strategy);
    assert.equal(body.transcription, true, strategy);
  }
});

test('join.js --no-transcription turns transcription off', async () => {
  const body = await createCallBody('direct', ['--no-transcription']);
  assert.equal(body.transcription, false);
});

test('join.js keeps transcription off for realtime calls', async () => {
  const body = await createCallBody('realtime', ['--transcription']);
  assert.equal(body.transcription, false);
});
