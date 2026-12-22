// Options of the Node run.sh entry (join.js): the documented realtime and timeout
// flags reach the call request, and invalid combinations are refused.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, buildCreateParams } from '../scripts/node/join.js';

const NODE_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'node');
const MEET = 'https://meet.google.com/abc-defg-hij';

test('join.js realtime and timeout flags reach the call', () => {
  const opts = parseArgs([
    MEET, '--voice-strategy', 'realtime', '--search', 'off',
    '--languages', 'Malayalam, English', '--interruption-loudness', '55',
    '--max-duration', '10', '--alone-timeout', '30', '--silence-timeout', '60',
  ]);
  const params = buildCreateParams(opts);
  assert.equal(params.transcription, false);
  assert.equal(params.max_duration, 600000);
  assert.equal(params.alone_timeout, 30000);
  assert.equal(params.silence_timeout, 60000);
  assert.equal(params.realtime.search, false);
  assert.deepEqual(params.realtime.languages, ['Malayalam', 'English']);
  assert.equal(params.realtime.vad_confirm_ms, 500);
  assert.equal(params.realtime.vad_min_loud_frames, 14);
  assert.equal(params.realtime.voice, 'female.breezy');
});

test('join.js collaborative flags reach the call', () => {
  const opts = parseArgs([
    MEET, '--voice-strategy', 'collaborative', '--trigger-words', 'juno, hey juno',
    '--context', 'You help with code.', '--barge-in-prevention', 'off', '--voice', 'voice.bella',
    '--max-duration', '15',
  ]);
  const params = buildCreateParams(opts);
  assert.equal(params.max_duration, 900000);
  assert.deepEqual(params.collaborative, {
    trigger_words: ['juno', 'hey juno'],
    barge_in_prevention: false,
    voice: 'voice.bella',
    context: 'You help with code.',
  });
});

test('join.js direct voice keeps direct strategy by default', () => {
  const opts = parseArgs([MEET, '--voice', 'af_heart']);
  assert.equal(opts.voiceStrategy, 'direct');
  const params = buildCreateParams(opts);
  assert.equal(params.realtime, undefined);
  assert.equal(params.collaborative, undefined);
});

test('join.js refuses invalid option combinations', () => {
  for (const extra of [
    ['--voice-strategy', 'direct', '--languages', 'English'],
    ['--voice-strategy', 'direct', '--interruption-loudness', '55'],
    ['--voice-strategy', 'realtime', '--interruption-loudness', '101'],
  ]) {
    const r = spawnSync(process.execPath, [join(NODE_DIR, 'join.js'), MEET, ...extra], { encoding: 'utf8' });
    assert.equal(r.status, 1, r.stderr);
    assert.ok(r.stderr.length > 0);
  }
});

test('join.js also starts when the skill is installed as a linked folder', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'agentcall-link-'));
  try {
    const link = join(tmp, 'node');
    symlinkSync(NODE_DIR, link, 'junction');
    const r = spawnSync(process.execPath, [join(link, 'join.js')], { encoding: 'utf8' });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /Usage: join\.js/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
