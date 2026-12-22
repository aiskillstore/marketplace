// The avatar pages: "interrupted" is a short signal (3 s), and drawing never depends on the page
// being visible (the meeting still sees a page the browser calls hidden).
// Run: node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const UI_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'ui-templates');
const page = (name) => readFileSync(join(UI_DIR, name, 'index.html'), 'utf8');

// Just enough of a browser to run a page's own script: text and timers, no drawing.
function open(name) {
  const els = {}, timers = [];
  const any = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : any()), set: () => true, apply: () => any() });
  const el = () => ({ textContent: '', className: '', src: '', style: { setProperty() {} }, dataset: {}, classList: { add() {}, remove() {}, toggle() {} },
    appendChild() {}, querySelector: () => null, addEventListener() {}, getContext: () => any(), remove() {} });
  let socket, player;
  class AgentCallAudio {
    constructor(o) { Object.assign(this, o); this.playing = false; this.interrupted = false; player = this; }
    isPlaying() { return this.playing; }
    handleEvent() {}
  }
  class WebSocket { constructor() { socket = this; this.readyState = 1; this.sent = []; } send(d) { this.sent.push(JSON.parse(d)); } }
  WebSocket.OPEN = 1;
  const window = { location: { search: '?ws=ws%3A%2F%2Fx&name=Juno' }, addEventListener() {}, innerWidth: 1280, innerHeight: 720 };
  const ctx = vm.createContext({ window, URLSearchParams, WebSocket, AgentCallAudio, console, JSON, Math, Map, Object, Array, CSS: { escape: (s) => s },
    document: { getElementById: (id) => (els[id] ||= el()), createElement: el, body: el(), addEventListener() {}, querySelector: () => null },
    navigator: { mediaDevices: { getUserMedia: async () => ({}) } }, AudioContext: class { constructor() { return any(); } },
    fetch: async () => ({ ok: false }), requestAnimationFrame: () => 1, setInterval: () => 0,
    setTimeout: (fn, ms) => { timers.push({ fn, ms, on: true }); return timers.length; }, clearTimeout: (id) => { if (timers[id - 1]) timers[id - 1].on = false; } });
  const code = [...page(name).matchAll(/<script(?![^>]*src=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n');
  vm.runInContext(code, ctx);
  const label = () => (els.status || els.activity || els['agent-status']).textContent.toLowerCase();
  return { player, label, socket: () => socket, message: (o) => socket.onmessage({ data: typeof o === 'string' ? o : JSON.stringify(o) }),
    threeSeconds: () => timers.filter((t) => t.on && t.ms === 3000).forEach((t) => { t.on = false; t.fn(); }) };
}

for (const name of ['pattern', 'ring', 'avatar', 'dashboard', 'orb', 'voice-agent']) {
  test(`${name}: "interrupted" goes back to "listening" after 3 s`, () => {
    const p = open(name);
    p.player.onInterrupted({ reason: 'user_speaking', played: [], not_played: [] });
    p.player.interrupted = true;
    assert.equal(p.label(), 'interrupted');
    assert.equal(p.socket().sent.at(-1).type, 'tts.interrupted');
    p.message({ event: 'voice.state', state: 'interrupted' });
    assert.equal(p.label(), 'interrupted');
    p.threeSeconds();
    assert.equal(p.label(), 'listening');
  });

  test(`${name}: a state that arrives within the 3 s stays`, () => {
    const p = open(name);
    p.player.onInterrupted({ reason: 'user_speaking', played: [], not_played: [] });
    p.message({ event: 'voice.state', state: 'thinking' });
    p.threeSeconds();
    assert.match(p.label(), /^thinking/);
  });

  test(`${name}: broken messages are ignored`, () => {
    const p = open(name);
    for (const bad of ['not json', 'null', '5', '"text"']) p.message(bad);
    p.message({ event: 'voice.state', state: 'thinking' });
    assert.match(p.label(), /^thinking/);
  });
}

test('no page stops drawing when the browser calls it hidden', () => {
  for (const name of ['pattern', 'ring', 'avatar', 'dashboard', 'orb', 'blank', 'voice-agent']) {
    assert.doesNotMatch(page(name), /document\.hidden|visibilitychange/, name);
  }
});
