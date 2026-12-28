import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const UI_DIR = join(__dirname, '..', 'ui-templates');
const require = createRequire(import.meta.url);
const AgentCallAudio = require('../ui-templates/agentcall-audio.js');

// Minimal faithful Web Audio mock: source.stop() schedules async onended like browsers do.
class MockAudioContext {
  constructor({ sampleRate = 24000 } = {}) {
    this.sampleRate = sampleRate;
    this.currentTime = 0;
    this.state = 'running';
    this.destination = {};
    this.suspendCalls = 0;
    this.resumeCalls = 0;
    this.sources = [];
  }
  suspend() {
    this.suspendCalls += 1;
    this.state = 'suspended';
    return Promise.resolve();
  }
  resume() {
    this.resumeCalls += 1;
    this.state = 'running';
    return Promise.resolve();
  }
  createBuffer(channels, length, sampleRate) {
    const data = new Float32Array(length);
    return {
      numberOfChannels: channels,
      length,
      sampleRate,
      duration: length / sampleRate,
      getChannelData: () => data,
    };
  }
  createBufferSource() {
    const src = {
      buffer: null,
      onended: null,
      disconnected: false,
      connect() {},
      disconnect() { this.disconnected = true; },
      start() {},
      stop() {
        // Real browsers dispatch `ended` asynchronously after stop().
        queueMicrotask(() => {
          if (typeof this.onended === 'function') this.onended();
        });
      },
    };
    this.sources.push(src);
    return src;
  }
}

function makePcmBase64(sampleCount = 2400) {
  const buf = Buffer.alloc(sampleCount * 2); // 0.1s at 24kHz
  return buf.toString('base64');
}

function withMockAudio(fn) {
  const prev = globalThis.AudioContext;
  globalThis.AudioContext = MockAudioContext;
  try {
    return fn();
  } finally {
    if (prev === undefined) delete globalThis.AudioContext;
    else globalThis.AudioContext = prev;
  }
}

test('clear({ suppressStateChange: true }) does not fire stale async onended callbacks', async () => {
  await withMockAudio(async () => {
    const states = [];
    const interrupted = [];
    const player = new AgentCallAudio({
      onStateChange: (playing) => states.push(playing),
      onInterrupted: (info) => interrupted.push(info),
    });

    player.handleEvent({ type: 'tts.started' });
    player.handleEvent({ type: 'tts.webpage_audio', data: makePcmBase64(24000), sentence_index: 0, sentence_text: 'Hello there.', duration_ms: 1000 });
    assert.deepEqual(states, [true]);

    // Trigger 2-word confirmed interruption
    player.handleEvent({ type: 'transcript.partial', text: 'wait stop' });
    // Flush microtasks where stop() would have fired async onended
    await Promise.resolve();
    await Promise.resolve();

    assert.equal(interrupted.length, 1);
    assert.deepEqual(interrupted[0].not_played, ['Hello there.']);
    // Must NOT have emitted false after suppressStateChange
    assert.deepEqual(states, [true]);
    assert.equal(player.ctx.state, 'running');
  });
});

test('tts.audio_clear during partial-suspend window resumes AudioContext', () => {
  withMockAudio(() => {
    const player = new AgentCallAudio();
    player.handleEvent({ type: 'tts.webpage_audio', data: makePcmBase64(24000) });
    // 1 word suspends context and starts 2s timer
    player.handleEvent({ type: 'transcript.partial', text: 'wait' });
    assert.equal(player.ctx.state, 'suspended');

    // Authoritative clear arrives before 2s timer expires
    player.handleEvent({ type: 'tts.audio_clear' });
    assert.equal(player.ctx.state, 'running');
    assert.equal(player.interrupted, false);
    assert.equal(player.partialWindowTimer, null);
  });
});

test('direct mode with tts.started gates stale chunks until next tts.started', () => {
  withMockAudio(() => {
    const player = new AgentCallAudio();
    player.handleEvent({ type: 'tts.started' });
    player.handleEvent({ type: 'tts.webpage_audio', data: makePcmBase64(24000) });
    player.handleEvent({ type: 'transcript.partial', text: 'hold on' });
    assert.equal(player.interrupted, true);

    // In-flight stale chunk dropped
    player.handleEvent({ type: 'tts.webpage_audio', data: makePcmBase64(24000) });
    assert.equal(player.isPlaying(), false);

    // Next tts.started opens gate
    player.handleEvent({ type: 'tts.started' });
    player.handleEvent({ type: 'tts.webpage_audio', data: makePcmBase64(24000) });
    assert.equal(player.isPlaying(), true);
  });
});

test('guards null events, empty partials, malformed base64, tiny PCM, and missing duration_ms', () => {
  withMockAudio(() => {
    const interrupted = [];
    const player = new AgentCallAudio({ onInterrupted: (i) => interrupted.push(i) });

    // Must not throw
    player.handleEvent(null);
    player.handleEvent('not-an-object');
    player.handleEvent({ type: 'tts.webpage_audio', data: '!!!not-base64!!!' });
    player.handleEvent({ type: 'tts.webpage_audio', data: Buffer.from([1]).toString('base64') }); // 1 byte < 1 sample
    assert.equal(player.isPlaying(), false);

    // Play 1s chunk with missing duration_ms; empty partial must NOT suspend context
    player.handleEvent({ type: 'tts.webpage_audio', data: makePcmBase64(24000), sentence_index: 0, sentence_text: 'Cut mid-way.' });
    player.handleEvent({ type: 'transcript.partial', text: '   ' });
    assert.equal(player.ctx.state, 'running');
    assert.equal(player.partialPending, false);

    // Interrupt at t=0.2s — fallback duration (1000ms) classifies sentence as not_played
    player.ctx.currentTime = 0.2;
    player.handleEvent({ type: 'transcript.partial', text: 'excuse me' });
    assert.equal(interrupted.length, 1);
    assert.deepEqual(interrupted[0].not_played, ['Cut mid-way.']);
    assert.deepEqual(interrupted[0].played, []);
  });
});

test('UI templates harden against XSS, referrer leaks, and state clobbering', () => {
  const dashboard = readFileSync(join(UI_DIR, 'dashboard', 'index.html'), 'utf8');
  assert.doesNotMatch(dashboard, /\.innerHTML\s*=/, 'dashboard must not assign innerHTML');
  assert.match(dashboard, /new Map\(\)/, 'dashboard should store participants in a Map');

  const avatar = readFileSync(join(UI_DIR, 'avatar', 'index.html'), 'utf8');
  assert.match(avatar, /name="referrer"\s+content="no-referrer"/);
  assert.match(avatar, /referrerpolicy="no-referrer"/);

  const pattern = readFileSync(join(UI_DIR, 'pattern', 'index.html'), 'utf8');
  assert.doesNotMatch(pattern, /\nsetState\("listening"\);\s*\n\s*\/\/ --- Work-in-progress/);
  assert.match(pattern, /scaleY\(1\.2\)/);

  const ring = readFileSync(join(UI_DIR, 'ring', 'index.html'), 'utf8');
  assert.match(ring, /if \(config\.pulse\)\s*\{\s*rafId = requestAnimationFrame\(draw\);/);
});
