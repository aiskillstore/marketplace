#!/usr/bin/env node
/**
 * AgentCall — Visual Voice Bridge with Screenshare (Node.js)
 *
 * Like bridge.js but with visual presence + screenshare capability.
 * The bot joins with an animated avatar (voice states visible to participants)
 * and can screenshare any URL into the meeting.
 *
 * Uses webpage-av-screenshare mode. By default starts a local avatar template
 * server and tunnels it to the cloud — no manual setup needed.
 *
 * Everything from bridge.js is included:
 *   - VAD coalescing (state machine), chat I/O, raise hand, screenshots, graceful exit
 *
 * Additional features:
 *   - Bot has a visual avatar (7 voice states: listening, speaking, etc.)
 *   - Agent can screenshare public URLs or local ports into the meeting
 *   - Screenshare can be started/stopped dynamically during the call
 *   - Tunnel client runs automatically for local UI and screenshare
 *
 * Additional stdin commands:
 *   {"command": "screenshare.start", "url": "https://slides.google.com/..."}
 *   {"command": "screenshare.start", "port": 3001}
 *   {"command": "screenshare.swap", "port": 3002}            // atomic stop+start
 *   {"command": "screenshare.swap", "url": "https://..."}    // atomic stop+start
 *   {"command": "screenshare.stop"}
 *   {"command": "set_state", "state": "thinking"}
 *
 * Reserved bot (--reservation-id res_..., booked with reserve.js): extra stdout
 * event {"event": "call.reservation", "result": "claimed" | ...}; claimed = fast start.
 *
 * Collaborative voice strategy (--voice-strategy collaborative): voice
 * intelligence speaks for the bot. Speak with inject.verbatim / inject.natural
 * (tts.speak is rejected), steer with trigger.speak / voice.contribute /
 * voice.context_update. Each gets the backend's command.ack or command.error.
 * Extra stdout events: voice.text, call.degraded, call.recovered, and
 * voice.state with --voice-events.
 *
 * Realtime voice strategy (--voice-strategy realtime): a realtime voice model in
 * the cloud is the bot's voice and drives the avatar's states; it asks you only
 * when needed: {"event": "agent.request", "request_id", "question", "transcript":
 * [lines since the previous request]}. Answer with inject.natural +
 * request_id (several per request: "final": false for status updates; "silent":
 * true for facts kept until asked). Also agent.leave_request. Realtime voice
 * commands: only inject.natural, voice.context_update, tasks.set (also shown on
 * the avatar); tts.speak, inject.verbatim, trigger.speak and
 * voice.contribute are refused with command.error. Live transcript lines go to the
 * --output file, and to stdout with --transcript-events.
 *
 * Usage:
 *     export AGENTCALL_API_KEY="ak_ac_your_key"
 *     node bridge-visual.js "https://meet.google.com/abc" --name "Claude"
 *     node bridge-visual.js "https://meet.google.com/abc" --webpage-url "https://your-site.com/avatar"
 *     node bridge-visual.js "https://meet.google.com/abc" --ui-port 3000
 *
 * Dependencies:
 *     npm install ws
 */

import { readFileSync, existsSync, appendFileSync, readdirSync, statSync } from 'fs';
import { join, dirname, resolve as resolvePath, sep } from 'path';
import { homedir } from 'os';
import { createInterface } from 'readline';
import { createServer } from 'http';
import { createConnection } from 'net';
import { fileURLToPath } from 'url';
import WebSocket from 'ws';
import {
  keepAlive, logRetry, makeSureCallEnded, openSocket, reconnectCall, retryDelay, sleepUnlessDone, socketAnswers,
} from './reconnect.js';
import { encodePath, fetchLocal, stripPrefix } from './tunnel.js';
import {
  chatFailed, SENT_CHATS_MAX,
  lineTime, stdinCommandName, VOICE_COMMANDS, DEGRADED_HINT,
  voiceCommandPayload, backendReply, collaborativeConfig,
  REALTIME_DEGRADED_HINT, LEAVE_REQUEST_HINT, realtimeConfig,
  REALTIME_REFUSED, REALTIME_REFUSED_MSG,
  defaultStrategy, zoomOptions, botReadyEvent, callEndedEvent,
} from './stdin-commands.js';

// ──────────────────────────────────────────────────────────────────────────────
// SCREENSHARE HELPERS
//
// FirstCall's headless browser caches the screenshare URL aggressively — a swap
// from one local port to another keeps showing the OLD content because the URL
// (https://tunnel/screenshare/) doesn't change.
//
// Cache-buster: append ?_acv=<ms> so every start is a fresh URL.
// Pre-flight: TCP-probe the local port before sending start, so a dead port
//             produces a clear screenshare.error instead of a silent white page.
// ScreenshareState: lets screenshare.swap wait for FirstCall to confirm the
//             previous screenshare has stopped before issuing the new start.
// ──────────────────────────────────────────────────────────────────────────────

function isPortReachable(port, timeoutMs = 500) {
  return new Promise((resolve) => {
    const socket = createConnection({ host: 'localhost', port, autoSelectFamily: true }); // 127.0.0.1 or ::1
    const cleanup = () => { try { socket.destroy(); } catch {} };
    const timer = setTimeout(() => { cleanup(); resolve(false); }, timeoutMs);
    socket.once('connect', () => { clearTimeout(timer); cleanup(); resolve(true); });
    socket.once('error', () => { clearTimeout(timer); cleanup(); resolve(false); });
  });
}

function cacheBustedUrl(base) {
  // Per RFC 3986, query must precede fragment. Split off any #frag, append
  // the cache-buster to the query, then reattach the fragment.
  // Only used for the local tunnel URL — never for external URLs (would break
  // signed URLs like S3/CloudFront/Vimeo where the signature includes the query).
  const hashIdx = base.indexOf('#');
  let fragment = '';
  if (hashIdx !== -1) {
    fragment = base.substring(hashIdx);
    base = base.substring(0, hashIdx);
  }
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}_acv=${Date.now()}${fragment}`;
}

class ScreenshareState {
  constructor(port = 0) {
    this.active = false;
    this.port = port;       // local port being shared through the tunnel (0 = a public URL / nothing)
    this.starts = 0;        // shares issued by this bridge (tells a newer share from the dropped one)
    this.resharing = false; // sharing again after a drop: its "stopped" is not news for the agent
    this.botAway = false;   // Zoom removed the bot for now (call.zoom_rejoining … call.zoom_rejoined)
    this._waiters = [];
    this._queue = Promise.resolve();
  }
  // The bridge issued screenshare.start.
  markStarting(port = 0) {
    this.port = port;
    this.starts++;
    this.markStarted();
  }
  // FirstCall confirmed screenshare.started (also a share set up at call creation).
  markStarted() { this.active = true; }
  // One start / stop / swap / re-share at a time, in order.
  run(fn) {
    const result = this._queue.then(fn);
    this._queue = result.catch(() => {});
    return result;
  }
  markStopped() {
    this.active = false;
    const ws = this._waiters;
    this._waiters = [];
    ws.forEach((resolve) => resolve(true));
  }
  // Returns Promise<boolean>: true if FirstCall confirmed stop, false on timeout.
  waitStopped(timeoutMs = 5000) {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this._waiters = this._waiters.filter((w) => w !== resolver);
        resolve(false);
      }, timeoutMs);
      const resolver = (ok) => { clearTimeout(timer); resolve(ok); };
      this._waiters.push(resolver);
    });
  }
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// ──────────────────────────────────────────────────────────────────────────────
// CONFIG
// ──────────────────────────────────────────────────────────────────────────────

const CONFIG_PATH = join(homedir(), '.agentcall', 'config.json');
let _cfg = {};
if (existsSync(CONFIG_PATH)) {
  try { _cfg = JSON.parse(readFileSync(CONFIG_PATH, 'utf-8')); } catch {}
}

const API_BASE = process.env.AGENTCALL_API_URL || _cfg.api_url || 'https://api.agentcall.dev';
const API_KEY = process.env.AGENTCALL_API_KEY || _cfg.api_key || '';

if (!API_KEY) {
  console.error('[bridge] API key not found. Set AGENTCALL_API_KEY env var or save to ~/.agentcall/config.json');
  process.exit(1);
}

// Normalize em/en dashes to commas — Kokoro mispronounces them
// (reads U+2014 as "circumflex something" on some text paths).
// Pure replacement, no stripping; everything else passes through.
function sanitizeTtsText(text) {
  return (text || '').replace(/—/g, ', ').replace(/–/g, ', ');
}

// Split text on sentence terminators (.!?) followed by whitespace, OR on
// newlines. Used by the bridge to break multi-sentence tts.speak into
// per-sentence backend dispatches: first audio reaches the meeting in <1s
// regardless of paragraph length, played/not_played boundaries stay exact,
// and the agent still receives one tts.done per tts.speak. Single-sentence
// text returns a 1-element array (passthrough).
function splitSentences(text) {
  if (!text) return [];
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map(s => s.trim())
    .filter(s => s.length > 0);
}

// ──────────────────────────────────────────────────────────────────────────────
// ARGS
// ──────────────────────────────────────────────────────────────────────────────

function parseArgs() {
  const args = process.argv.slice(2);
  const opts = {
    meetURL: '',
    name: 'Agent',
    voice: '',
    vadTimeout: 1.25,
    output: '',
    webpageURL: '',
    screenshareURL: '',
    template: 'pattern',
    uiPort: 0,
    screensharePort: 0,
    maxDuration: 0,
    aloneTimeout: 0,
    silenceTimeout: 0,
    voiceStrategy: '',
    zoomJoin: 'auto',
    zoomConnections: '',
    triggerWords: '',
    context: '',
    bargeInPrevention: 'on',
    voiceEvents: false,
    audience: 'auto',
    search: 'on',
    transcriptEvents: false,
    reservationID: '',
  };

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (!a.startsWith('--') && !opts.meetURL) { opts.meetURL = a; }
    else if (a === '--name') opts.name = args[++i];
    else if (a === '--voice') opts.voice = args[++i];
    else if (a === '--vad-timeout') opts.vadTimeout = parseFloat(args[++i]);
    else if (a === '--output') opts.output = args[++i];
    else if (a === '--webpage-url') opts.webpageURL = args[++i];
    else if (a === '--screenshare-url') opts.screenshareURL = args[++i];
    else if (a === '--template') opts.template = args[++i];
    else if (a === '--ui-port') opts.uiPort = parseInt(args[++i]);
    else if (a === '--screenshare-port') opts.screensharePort = parseInt(args[++i]);
    else if (a === '--max-duration') opts.maxDuration = parseInt(args[++i]);
    else if (a === '--alone-timeout') opts.aloneTimeout = parseInt(args[++i]);
    else if (a === '--silence-timeout') opts.silenceTimeout = parseInt(args[++i]);
    else if (a === '--voice-strategy') opts.voiceStrategy = args[++i];
    else if (a === '--trigger-words') opts.triggerWords = args[++i];
    else if (a === '--context') opts.context = args[++i];
    else if (a === '--barge-in-prevention') opts.bargeInPrevention = args[++i];
    else if (a === '--voice-events') opts.voiceEvents = true;
    else if (a === '--audience') opts.audience = args[++i];
    else if (a === '--search') opts.search = args[++i];
    else if (a === '--languages') opts.languages = args[++i];
    else if (a === '--interruption-loudness') opts.interruptionLoudness = args[++i];
    else if (a === '--transcript-events') opts.transcriptEvents = true;
    else if (a === '--reservation-id') opts.reservationID = args[++i];
    else if (a === '--zoom-join') opts.zoomJoin = args[++i];
    else if (a === '--zoom-connections') opts.zoomConnections = args[++i];
  }

  if (!opts.meetURL) {
    console.error('Usage: bridge-visual.js <meet-url> [--name Agent] [--template pattern] [--ui-port 3000]\n'
      + '  Collaborative: --voice-strategy collaborative [--trigger-words "juno,zuno"] [--context "..."]\n'
      + '                 [--barge-in-prevention on|off] [--voice voice.heart] [--voice-events]\n'
      + '  Realtime:      --voice-strategy realtime [--voice female.breezy] [--trigger-words ...] [--context "..."]\n'
      + '                 [--audience auto|one-on-one|team] [--search on|off] [--languages "Malayalam,English"]\n'
      + '                 [--interruption-loudness 55]\n'
      + '                 [--transcript-events] [--voice-events]\n'
      + '  Reserved bot:  --reservation-id res_... (booked with reserve.js, mode webpage-av-screenshare; fast join)\n'
      + '  Zoom:          --zoom-join auto|obf|browser [--zoom-connections zc_...,zc_...] (see zoom.js)\n'
      + '  Default strategy: realtime (direct for listen-only / note-taking; a direct --voice keeps direct)');
    process.exit(1);
  }
  if (!opts.voiceStrategy) {
    opts.voiceStrategy = defaultStrategy(opts.voice);
    if (opts.voiceStrategy === 'direct') console.error(`--voice ${opts.voice} is a direct voice: using --voice-strategy direct`);
  }
  if (!['auto', 'obf', 'browser'].includes(opts.zoomJoin)) {
    console.error('--zoom-join must be auto, obf or browser');
    process.exit(1);
  }
  opts.zoom = zoomOptions(opts.zoomJoin, opts.zoomConnections);
  if (!['direct', 'collaborative', 'realtime'].includes(opts.voiceStrategy)) {
    console.error('--voice-strategy must be direct, collaborative or realtime');
    process.exit(1);
  }
  if (!['on', 'off'].includes(opts.bargeInPrevention)) {
    console.error('--barge-in-prevention must be on or off');
    process.exit(1);
  }
  if (opts.languages && opts.voiceStrategy !== 'realtime') {
    console.error('--languages needs --voice-strategy realtime');
    process.exit(1);
  }
  if (opts.interruptionLoudness !== undefined && opts.voiceStrategy !== 'realtime') {
    console.error('--interruption-loudness needs --voice-strategy realtime');
    process.exit(1);
  }
  if (opts.voiceStrategy === 'realtime') {
    const { realtime, voice, error } = realtimeConfig(opts);
    if (error) {
      console.error(error);
      process.exit(1);
    }
    opts.realtime = realtime;
    opts.collaborative = null;
    opts.voice = voice;
  } else {
    const { collaborative, voice, error } = collaborativeConfig(opts);
    if (error) {
      console.error(error);
      process.exit(1);
    }
    opts.collaborative = collaborative;
    opts.realtime = null;
    opts.voice = voice;
  }

  // If using local port or public URL, don't use template
  if (opts.uiPort || opts.webpageURL) opts.template = '';

  return opts;
}

// ──────────────────────────────────────────────────────────────────────────────
// EMIT
// ──────────────────────────────────────────────────────────────────────────────

let outputFile = '';

function emit(event) {
  const line = JSON.stringify(event);
  console.log(line);
  if (outputFile) {
    try { appendFileSync(outputFile, line + '\n'); } catch {}
  }
}

// Write an event to the --output file only (not stdout).
function emitFile(event) {
  if (outputFile) {
    try { appendFileSync(outputFile, JSON.stringify(event) + '\n'); } catch {}
  }
}

const now = () => new Date().toISOString();

// A line of the conversation: the --output file gets it with the time it was said (the time of
// writing if unknown), stdout without: every character there costs the agent tokens.
// Realtime: on stdout only with --transcript-events.
function emitTranscript(line, timestamp, toStdout = true) {
  if (toStdout) console.log(JSON.stringify(line));
  emitFile({ ...line, timestamp: lineTime(timestamp) || now() });
}

function emitErr(msg) {
  console.error(`[bridge] ${msg}`);
}

// Emit command.ack once a recognized stdin command is accepted (before it is
// forwarded), and command.error for an unknown command. Lets an operator tell
// "the bridge received the line" from a shell/pipe delivery drop. request_id is
// echoed only when supplied. Mirrors _emit_command_ack / _emit_command_error
// in bridge-visual.py.
function emitCommandAck(command, requestId) {
  const event = { event: 'command.ack', command };
  if (requestId) event.request_id = requestId;
  emit(event);
}

function emitCommandError(command, message, requestId) {
  const event = { event: 'command.error', command, message };
  if (requestId) event.request_id = requestId;
  emit(event);
}

// meeting.mic → meeting.mic.result: the command.ack only means "sent"; the
// result reports the bot's real mic state. One mic command at a time per call,
// so no request_id matching; no result within 5 s becomes a command.error.
const MIC_RESULT_TIMEOUT_MS = 5000;
let micPending = null; // { action, timer }

function armMicResult(action) {
  if (micPending) clearTimeout(micPending.timer);
  micPending = {
    action,
    timer: setTimeout(() => {
      micPending = null;
      emitCommandError('mic', 'No mic result from the bot within 5s; the mic state is unknown.');
    }, MIC_RESULT_TIMEOUT_MS),
  };
}

function emitMicResult(event) {
  const action = micPending ? micPending.action : '';
  if (micPending) clearTimeout(micPending.timer);
  micPending = null;
  emit({
    event: 'meeting.mic.result',
    action,
    muted: event.muted,
    noop: event.noop || false,
    warning: event.warning ?? null,
  });
}

// ──────────────────────────────────────────────────────────────────────────────
// VAD STATE MACHINE — coalesces fragmented transcript.final into user.message.
// Structurally parallel to BargeInState below, kept as a separate instance
// with its own cooldown so the two timers can be tuned independently.
//
//   IDLE              — pending=[], no timer
//   WAITING_FOR_FINAL — partial seen (or partial cancelled an earlier
//                       cooldown); awaiting next final
//   COOLDOWN          — final received, cooldown timer ticking. New final
//                       restarts; new partial cancels and returns to
//                       WAITING_FOR_FINAL; expiry emits user.message.
//
// Anchoring on transcript.final (not "any STT event") removes partial-jitter
// noise. Trade-off: a truly silent mid-utterance pause longer than the
// cooldown splits the utterance — most speakers produce filler audio that
// triggers partials, so coalescing still works in practice.
//
// Failure mode: partial without a follow-up final leaves buffered text
// stuck until the next utterance's final (which would then merge them) or
// flush() on call end. Same shape as BargeInState's "stuck silent" trade-off.
// ──────────────────────────────────────────────────────────────────────────────

class VADBuffer {
  constructor(cooldown = 1.25, onComplete = null) {
    this.cooldownMs = cooldown * 1000;
    this.pending = [];
    this.speaker = 'User';
    this.timestamp = undefined; // when the first pending piece was said
    this.cooldownTimer = null;
    this.idleResolvers = [];
    this.isIdle = true;
    this.emitTask = null;
    this.onComplete = onComplete;
  }

  onTranscriptFinal(speaker, text, timestamp) {
    text = text.trim();
    if (!text) return;
    const wasEmpty = this.pending.length === 0;
    if (wasEmpty) this.timestamp = timestamp;
    this.pending.push(text);
    this.speaker = speaker;
    this._cancelCooldown();
    this.isIdle = false;
    this.cooldownTimer = setTimeout(() => this._cooldownFire(), this.cooldownMs);
    if (wasEmpty) {
      this.emitTask = this._waitAndEmit();
    }
  }

  onTranscriptPartial(speaker, text) {
    this._cancelCooldown();
    this.isIdle = false;
  }

  _cancelCooldown() {
    if (this.cooldownTimer) {
      clearTimeout(this.cooldownTimer);
      this.cooldownTimer = null;
    }
  }

  _cooldownFire() {
    this.cooldownTimer = null;
    this.isIdle = true;
    const resolvers = this.idleResolvers;
    this.idleResolvers = [];
    resolvers.forEach(r => r());
  }

  _waitUntilIdle() {
    if (this.isIdle) return Promise.resolve();
    return new Promise(r => this.idleResolvers.push(r));
  }

  async _waitAndEmit() {
    await this._waitUntilIdle();
    if (this.pending.length > 0 && this.onComplete) {
      const combined = this.pending.join(' ');
      const speaker = this.speaker;
      this.pending = [];
      await this.onComplete(speaker, combined, this.timestamp);
    }
  }

  async flush() {
    this._cancelCooldown();
    if (this.pending.length > 0 && this.onComplete) {
      const combined = this.pending.join(' ');
      const speaker = this.speaker;
      this.pending = [];
      await this.onComplete(speaker, combined, this.timestamp);
    }
    this.isIdle = true;
    const resolvers = this.idleResolvers;
    this.idleResolvers = [];
    resolvers.forEach(r => r());
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// BARGE-IN STATE MACHINE — see bridge.js source for full rationale.
// Three states (IDLE / WAITING_FOR_FINAL / COOLDOWN) anchored to
// transcript.final from FirstCall STT (fires after ~600ms of silence).
// Replaces the earlier partial-arrival-timing approach which was sensitive
// to network jitter and STT batching.
// ──────────────────────────────────────────────────────────────────────────────

class BargeInState {
  constructor() {
    this.cooldownMs = 1500;
    this.cooldownTimer = null;
    this.isIdle = true;          // start IDLE — first tts.speak fires immediately
    this.idleResolvers = [];
  }

  onPartial() {
    this._cancelCooldown();
    this.isIdle = false;
  }

  onFinal() {
    this._cancelCooldown();
    this.isIdle = false;
    this.cooldownTimer = setTimeout(() => {
      this.cooldownTimer = null;
      this.isIdle = true;
      const resolvers = this.idleResolvers;
      this.idleResolvers = [];
      resolvers.forEach(r => r());
    }, this.cooldownMs);
  }

  _cancelCooldown() {
    if (this.cooldownTimer) {
      clearTimeout(this.cooldownTimer);
      this.cooldownTimer = null;
    }
  }

  waitUntilIdle() {
    if (this.isIdle) return Promise.resolve();
    return new Promise(r => this.idleResolvers.push(r));
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// AUTO-THINKING — broadcasts voice.state=thinking on every user.message so the
// avatar shows visible feedback during agent processing. Cleared by the
// agent's next activity or by a 10s fallback. See bridge-visual.py for the
// full design rationale.
//
// Clear semantics:
//   tts.speak / set_state → cancel timer silently (their own visual takes over)
//   send_chat / screenshare.* / webpage.* / mic / raise_hand / leave →
//                cancel timer + broadcast voice.state=listening
//   screenshot   → leave thinking active (data-gathering input)
//   10s timeout  → broadcast voice.state=listening
// ──────────────────────────────────────────────────────────────────────────────

class AutoThinking {
  constructor(send) {
    // send = async (payload) => sends a JSON object over the WS to backend
    this.send = send;
    this.timeoutMs = 10000;
    this.timer = null;
    this.active = false;
  }

  async trigger() {
    this._cancelTimer();
    this.active = true;
    await this.send({ type: 'voice.state_update', state: 'thinking' });
    this.timer = setTimeout(() => this._fireTimeout(), this.timeoutMs);
  }

  async _fireTimeout() {
    this.timer = null;
    if (this.active) {
      this.active = false;
      await this.send({ type: 'voice.state_update', state: 'listening' });
    }
  }

  cancelSilent() {
    this._cancelTimer();
    this.active = false;
  }

  async cancelAndClear() {
    const wasActive = this.active;
    this._cancelTimer();
    this.active = false;
    if (wasActive) {
      await this.send({ type: 'voice.state_update', state: 'listening' });
    }
  }

  _cancelTimer() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// GATE RAISE-HAND — see bridge.py source for the full design rationale.
// If a gated tts.speak waits >10s for the human to stop talking, politely
// raise the bot's hand. In bridge-visual mode (withAvatarState=true), also
// flip the avatar to "waiting_to_speak". Last-write-wins on the avatar
// state — subsequent agent set_state or backend auto-state overrides.
//
// Lock-based dedupe via ttsChain: only the chain head awaits the gate,
// so at most one timer is armed at a time → at most one raise_hand per
// locked window. A new locked window (user starts a fresh monologue
// after the bot speaks) gets a fresh timer.
// ──────────────────────────────────────────────────────────────────────────────

class GateRaiseHand {
  constructor(send, withAvatarState = false) {
    this.send = send;
    this.withAvatarState = withAvatarState;
    this.delayMs = 10000;
    this.timer = null;
  }

  arm() {
    this._cancelTimer();
    this.timer = setTimeout(() => this._fire(), this.delayMs);
  }

  cancel() {
    this._cancelTimer();
  }

  async _fire() {
    this.timer = null;
    await this.send({ type: 'meeting.raise_hand' });
    if (this.withAvatarState) {
      await this.send({ type: 'voice.state_update', state: 'waiting_to_speak' });
    }
  }

  _cancelTimer() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// TEMPLATE SERVER
// ──────────────────────────────────────────────────────────────────────────────

const MIME_TYPES = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

function startTemplateServer(templateName) {
  return new Promise((resolve, reject) => {
    const templatesBase = join(__dirname, '..', '..', 'ui-templates');
    const templateDir = join(templatesBase, templateName);
    const sharedJsPath = join(templatesBase, 'agentcall-audio.js');

    if (!existsSync(templateDir)) {
      reject(new Error(`Template '${templateName}' not found at ${templateDir}`));
      return;
    }

    // Agent's current task list (max 3 strings, 30 chars each — validated in
    // the tasks.set command handler before write). Polled by templates via
    // GET /tasks.json (relative path, served through the tunnel as
    // /ui/tasks.json from the cloud's perspective).
    const state = { currentTasks: [] };

    const server = createServer((req, res) => {
      let urlPath = req.url.split('?')[0];

      // Serve shared JS
      if (urlPath === '/agentcall-audio.js' || urlPath === '/../agentcall-audio.js') {
        if (existsSync(sharedJsPath)) {
          res.writeHead(200, { 'Content-Type': 'application/javascript' });
          res.end(readFileSync(sharedJsPath, 'utf-8'));
          return;
        }
        res.writeHead(404);
        res.end('Not found');
        return;
      }

      // Serve agent's current task list (polled by templates every 2s for
      // live work-in-progress display).
      if (urlPath === '/tasks.json') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ tasks: state.currentTasks }));
        return;
      }

      // Serve index
      if (urlPath === '/' || urlPath === '') urlPath = '/index.html';

      const filePath = resolvePath(join(templateDir, urlPath));
      // Prevent path traversal — file must be inside template directory
      if (!filePath.startsWith(resolvePath(templateDir) + sep)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      if (!existsSync(filePath) || !statSync(filePath).isFile()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }

      const ext = '.' + filePath.split('.').pop();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(readFileSync(filePath));
    });

    // Port 0 = random available port
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      resolve({ server, port, state });
    });
    server.on('error', reject);
  });
}

// ──────────────────────────────────────────────────────────────────────────────
// TUNNEL CLIENT (inline, with path routing for UI + screenshare)
// ──────────────────────────────────────────────────────────────────────────────

// Request headers never forwarded to the local server: connection-scoped, or
// describing the body as it was before the tunnel re-encoded it.
const TUNNEL_SKIP_REQUEST_HEADERS = new Set(['host', 'content-length', 'connection', 'keep-alive',
  'transfer-encoding', 'te', 'trailer', 'upgrade', 'proxy-authorization', 'proxy-authenticate']);

class BridgeTunnelClient {
  constructor(tunnelWSURL, tunnelId, accessKey, uiPort, screensharePort = 0) {
    this.tunnelWSURL = tunnelWSURL;
    this.tunnelId = tunnelId;
    this.accessKey = accessKey;
    this.uiPort = uiPort;
    this.screensharePort = screensharePort;
    this.webpagePort = 0;
    this.onReconnect = null; // async callback: the tunnel is back after a drop
    this.ws = null;
    this.running = false;
    this._attempt = 0; // reconnect attempts since the tunnel was last stable
  }

  // Connects and registers. After a drop it reconnects by itself until close().
  async connect() {
    this.running = true;
    await this._open();
  }

  async _open() {
    const ws = await openSocket(this.tunnelWSURL);
    this.ws = ws;
    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(data.toString());
        if (msg.type === 'http.request') {
          this._handleHTTP(msg);
        } else if (msg.type === 'tunnel.error') {
          emitErr(`TUNNEL ERROR: ${msg.message || 'unknown'}`);
          if (this._attempt === 0) emit({ event: 'error', message: `Tunnel: ${msg.message || 'unknown'}` }); // not on every retry
        }
      } catch {}
    });
    // Stable again after 30 s: the next drop starts with short waits.
    const stable = setTimeout(() => { this._attempt = 0; }, 30000);
    ws.on('close', () => {
      clearTimeout(stable);
      if (!this.running) return;
      if (this._attempt === 0) emitErr('Tunnel connection lost');
      this._reconnect();
    });
    keepAlive(ws);
    ws.send(JSON.stringify({
      type: 'tunnel.register',
      payload: {
        tunnel_id: this.tunnelId,
        tunnel_access_key: this.accessKey,
        // Bodies travel as base64 both ways (binary-safe).
        capabilities: ['binary_bodies'],
      },
    }));
    emitErr(`Tunnel client connected (tunnel_id=${this.tunnelId.substring(0, 8)}...)`);
  }

  async _reconnect() {
    while (this.running) {
      const delay = retryDelay(this._attempt);
      const log = logRetry(this._attempt);
      this._attempt++;
      if (log) emitErr(`Tunnel reconnecting in ${delay}s (attempt ${this._attempt})...`);
      if (await sleepUnlessDone(delay, () => !this.running)) return;
      try {
        await this._open();
      } catch (e) {
        if (log) emitErr(`Tunnel reconnect failed: ${e.message}`);
        continue;
      }
      // The server only answers a registration it refuses (and closes): still open = accepted.
      const ws = this.ws;
      setTimeout(() => {
        if (this.running && ws === this.ws && ws.readyState === WebSocket.OPEN && this.onReconnect) {
          this.onReconnect().catch((e) => emitErr(`re-share: ${e.message || e}`));
        }
      }, 1000);
      return;
    }
  }

  _resolvePort(path) {
    const shared = this.screensharePort ? stripPrefix(path, '/screenshare') : null;
    if (shared) return { port: this.screensharePort, localPath: encodePath(shared) };
    const opened = this.webpagePort ? stripPrefix(path, '/webpage') : null;
    if (opened) return { port: this.webpagePort, localPath: encodePath(opened) };
    return { port: this.uiPort, localPath: encodePath(stripPrefix(path, '/ui') ?? path) };
  }

  _handleHTTP(msg) {
    const payload = msg.payload || msg;
    const requestId = payload.request_id || msg.request_id || '';
    const method = payload.method || 'GET';
    const path = payload.path || '/';
    const headers = {};
    for (const [k, v] of Object.entries(payload.headers || {})) {
      if (!TUNNEL_SKIP_REQUEST_HEADERS.has(k.toLowerCase())) headers[k] = v;
    }
    // The tunnel always sends request bodies as base64. body_encoding="base64"
    // marks a server that also accepts base64 responses (binary-safe); an
    // older server gets the legacy text format.
    const binary = payload.body_encoding === 'base64';
    const reqBody = payload.body ? Buffer.from(payload.body, binary ? 'base64' : 'utf8') : null;

    const { port, localPath } = this._resolvePort(path);

    const send = (out) => {
      if (this.ws?.readyState !== 1) return; // the tunnel dropped meanwhile; the page asks again
      this.ws.send(JSON.stringify({ type: 'http.response', request_id: requestId, payload: { request_id: requestId, ...out } }));
    };
    fetchLocal({ port, path: localPath, method, headers, body: reqBody }).then(({ status, headers: respHeaders, body }) => {
      send(binary
        ? { status, headers: respHeaders, body: body.toString('base64'), body_encoding: 'base64' }
        : { status, headers: respHeaders, body: body.toString() });
    }, (err) => send({ status: 502, headers: { 'Content-Type': 'text/plain' }, body: `Local server error: ${err.message}` }));
  }

  close() {
    this.running = false;
    if (this.ws) this.ws.close();
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// API
// ──────────────────────────────────────────────────────────────────────────────

async function apiCall(method, path, body) {
  const url = `${API_BASE}${path}`;
  const opts = {
    method,
    headers: { 'Authorization': `Bearer ${API_KEY}`, 'Content-Type': 'application/json' },
  };
  if (body) opts.body = JSON.stringify(body);
  const resp = await fetch(url, opts);
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`API error ${resp.status}: ${text}`);
  }
  return resp.json();
}

// ──────────────────────────────────────────────────────────────────────────────
// MAIN
// ──────────────────────────────────────────────────────────────────────────────

async function main() {
  const opts = parseArgs();
  outputFile = opts.output;
  if (outputFile) emitErr(`Events also writing to: ${outputFile}`);

  let uiPort = opts.uiPort;
  let templateServer = null;
  let templateState = null;

  // ── Start template server if needed ──
  if (opts.template && !opts.webpageURL && !uiPort) {
    try {
      const result = await startTemplateServer(opts.template);
      templateServer = result.server;
      templateState = result.state;
      uiPort = result.port;
      emitErr(`Template '${opts.template}' serving on port ${uiPort}`);
    } catch (e) {
      emit({ event: 'error', message: `Failed to start template: ${e.message}` });
      process.exit(1);
    }
  }

  // ── Create call ──
  emitErr(`Creating visual call for: ${opts.meetURL}`);
  let call;
  try {
    const params = {
      meet_url: opts.meetURL,
      bot_name: opts.name,
      mode: 'webpage-av-screenshare',
      voice_strategy: opts.collaborative ? 'collaborative' : 'direct',
      transcription: true,
    };
    if (opts.collaborative) params.collaborative = opts.collaborative;
    if (opts.realtime) {
      // The realtime voice hears and transcribes the meeting itself.
      params.voice_strategy = 'realtime';
      params.transcription = false;
      params.realtime = opts.realtime;
    }
    if (opts.webpageURL) params.webpage_url = opts.webpageURL;
    if (opts.screenshareURL) params.screenshare_url = opts.screenshareURL;
    if (uiPort) params.ui_port = uiPort;
    if (opts.screensharePort) params.screenshare_port = opts.screensharePort;
    if (opts.maxDuration > 0) params.max_duration = opts.maxDuration * 60000;
    if (opts.aloneTimeout > 0) params.alone_timeout = opts.aloneTimeout * 1000;
    if (opts.silenceTimeout > 0) params.silence_timeout = opts.silenceTimeout * 1000;
    if (opts.reservationID) params.reservation_id = opts.reservationID;
    if (opts.zoom) params.zoom = opts.zoom;
    call = await apiCall('POST', '/v1/calls', params);
  } catch (e) {
    emit({ event: 'error', message: e.message });
    process.exit(1);
  }

  const callId = call.call_id;
  const tunnelId = call.tunnel_id || '';
  const tunnelAccessKey = call.tunnel_access_key || '';
  const tunnelUrl = call.tunnel_url || '';
  emitErr(`Call created: ${callId}`);
  // The backend may adjust the name to what the meeting platform accepts
  // (e.g. Microsoft Teams: letters, numbers, spaces and - _ . only); the bot
  // joins under the returned name, so own-name matching uses it too.
  const botName = call.bot_name || opts.name;
  const created = { event: 'call.created', call_id: callId, status: call.status || '' };
  if (botName !== opts.name) {
    created.bot_name = botName;
    created.bot_name_requested = opts.name;
    emitErr(`Bot joins as "${botName}" (the meeting platform does not support some characters of "${opts.name}")`);
  }
  emit(created);

  // ── Start tunnel client if using local port ──
  // With a public page the tunnel is only for what the agent shares from this computer.
  const shareTunnelUrl = call.screenshare_tunnel_url || '';
  let tunnelClient = null;
  let tunnelBaseUrl = '';
  if (tunnelId && tunnelAccessKey && (uiPort || shareTunnelUrl)) {
    const tunnelWS = API_BASE.replace('https://', 'wss://').replace('http://', 'ws://');
    tunnelClient = new BridgeTunnelClient(
      `${tunnelWS}/internal/tunnel/connect`,
      tunnelId, tunnelAccessKey, uiPort, opts.screensharePort
    );
    tunnelBaseUrl = shareTunnelUrl ? shareTunnelUrl.replace(/\/screenshare\/$/, '') : tunnelUrl.replace(/\/ui\/?$/, '');
    try {
      await tunnelClient.connect();
      emitErr('Tunnel client connected — waiting for bot to join');
    } catch (e) {
      // The call is already open, so don't quit: the bot joins (or can share) once the tunnel is there.
      emit({ event: 'error', message: `Tunnel connection failed: ${e.message}. Trying again.` });
      tunnelClient._reconnect();
    }
  }

  // ── Screenshare state (tracks active/stopped for screenshare.swap) ──
  const screenshareState = new ScreenshareState(tunnelClient ? opts.screensharePort : 0);
  // --screenshare-port: with a local page the bot shares it by itself; with a public page we ask.
  let firstScreen = shareTunnelUrl && !opts.screenshareURL ? opts.screensharePort : 0;

  // ── Auto-thinking + VAD buffer ──
  // auto_thinking flips the avatar to "thinking" on every user.message so the
  // user sees visible feedback during agent processing. Cleared by the agent's
  // next activity (see stdin dispatch) or by a 10s fallback. See AutoThinking
  // class above. `send` is bound to safeSend, defined below — the closure
  // resolves at call time (after safeSend is in scope).
  // Collaborative: off — voice intelligence sends the real voice states.
  // Realtime: off too — the backend sends thinking / speaking / listening.
  const autoThinking = (opts.collaborative || opts.realtime) ? null : new AutoThinking((payload) => safeSend(payload));
  const vad = new VADBuffer(opts.vadTimeout, async (speaker, text, timestamp) => {
    emitTranscript({ event: 'user.message', speaker, text }, timestamp);
    if (autoThinking) await autoThinking.trigger();
  });

  // ── Connect WebSocket ──
  const wsURL = API_BASE.replace('https://', 'wss://').replace('http://', 'ws://');
  const wsURI = `${wsURL}/v1/calls/${callId}/ws?api_key=${API_KEY}`;
  let ws;
  try {
    ws = new WebSocket(wsURI);
  } catch (e) {
    emit({ event: 'error', message: `WebSocket connection failed: ${e.message}` });
    process.exit(1);
  }

  // ── State ──
  const botNameLower = botName.toLowerCase();
  let isSpeaking = false;
  let ready = ''; // who told us that the bot is in: 'event' (call.bot_ready) or 'state' (call.state)
  let greeted = false;
  const participants = new Set();
  let done = false;
  const bargeIn = new BargeInState();

  // ── Echo suppression for outbound chat ──
  // FirstCall echoes our own chat back as chat.message events. Without this,
  // the agent would see its own send_chat replayed as chat.received. Filtering
  // by sender == bot_name alone is wrong — it drops legit human chat from
  // participants who happen to share the bot's display name. We instead match
  // on (sender == bot AND text equals something we just sent), with pop-on-
  // match so each outbound chat consumes exactly one echo. The echo
  // comes once the message is posted.
  const sentChats = []; // ring buffer, manually capped at SENT_CHATS_MAX

  // sleep helper used by safeSend's retry backoff.
  function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

  // ── Non-blocking TTS dispatcher ──
  // ttsChain serializes tts.speak forwards so the agent's ordering survives
  // (Node's rl.on('line', ...) handlers run in parallel — without the chain,
  // two rapid tts.speak commands would race through the gate independently
  // and could land at the backend out of order). Other commands fire from
  // their own line handlers immediately without joining this chain.
  // ── Gate raise-hand ──
  // Webpage mode — flips avatar to "waiting_to_speak" alongside the
  // meeting.raise_hand when the gate stays locked >10s.
  const gateRaiseHand = new GateRaiseHand((payload) => safeSend(payload), true);

  let ttsChain = Promise.resolve();
  // Incremented on tts.interrupted; any pending ttsChain task that captured
  // a lower seq at enqueue time will short-circuit instead of sending its
  // (now-stale) tts.speak. JS Promise chains can't be cancelled mid-chain,
  // so this seq pattern is the equivalent of Python's pending_tts.cancel().
  let interruptSeq = 0;

  // ── Sentence-batch queue ──
  // Multi-sentence tts.speak from the agent is split into N backend tts.speaks
  // for pipelined Kokoro synthesis. Each batch entry tracks the expected vs.
  // received count of backend tts.done events; when balanced, ONE aggregated
  // tts.done is forwarded to the agent (matching the agent's 1:1 mental model
  // of tts.speak → tts.done). FIFO since the backend ttsQueue + ttsWorker is
  // FIFO. Cleared on tts.interrupted / tts.error. Single-sentence tts.speaks
  // bypass this queue entirely (passthrough).
  const batchQueue = [];
  function enqueueTts(payload) {
    const mySeq = interruptSeq;
    ttsChain = ttsChain
      .then(async () => {
        // Short-circuit if an interrupt happened since this task was scheduled.
        if (mySeq !== interruptSeq) return;
        // Barge-in gate via state machine — blocks until BargeInState
        // transitions back to IDLE (transcript.final + cooldown elapsed).
        gateRaiseHand.arm();
        try {
          await bargeIn.waitUntilIdle();
        } finally {
          gateRaiseHand.cancel();
        }
        if (done) return;
        // Re-check after gate wait: a long-parked task may have been
        // bypassed by an interrupt that fired while we waited.
        if (mySeq !== interruptSeq) return;
        if (await safeSend(payload)) {
          // Only in the file (the agent knows its own words): for the transcript.
          emitFile({ event: 'bot.said', text: payload.text, timestamp: now() });
        }
      })
      .catch(e => emitErr(`tts task: ${e.message || e}`));
  }

  // ── Safe send with retry (handles WS reconnect windows) ──
  async function safeSend(payload) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify(payload));
          return true;
        }
        throw new Error('ws not open');
      } catch (e) {
        emitErr(`send failed (attempt ${attempt + 1}/3): ${e.message || e}`);
        await sleep(500 * (attempt + 1));
      }
    }
    emitErr(`dropped command after 3 failures: ${payload.type || '?'}`);
    return false;
  }

  // ── Screenshare ──
  // screenshare.start / stop / swap from the agent (run through screenshareState.run).
  async function screenshareCommand(command, cmd) {
    if (command === 'screenshare.start') {
      let url = cmd.url || '';
      const port = cmd.port || 0;
      if (port && tunnelClient && tunnelBaseUrl) {
        // Pre-flight: confirm something is actually listening locally.
        // Catches the "white screen" failure mode where the agent forgot
        // to start its HTTP server, or killed it before sending start.
        const reachable = await isPortReachable(port);
        if (!reachable) {
          emit({ event: 'screenshare.error',
                 message: `localhost:${port} is not reachable. Is your local server running?` });
          return;
        }
        tunnelClient.screensharePort = port;
        url = cacheBustedUrl(tunnelBaseUrl + '/screenshare/');
        emitErr(`Screenshare tunneling localhost:${port}`);
      }
      // External URLs pass through unchanged. Cache-busting is applied only to
      // the local tunnel URL because that URL is byte-identical across swaps;
      // appending ?_acv would break signed URLs (S3 pre-signed, Vimeo private,
      // Power BI secure embed, etc.) where the signature covers the query.
      if (url) {
        screenshareState.markStarting(tunnelClient && tunnelBaseUrl ? port : 0);
        await safeSend({ type: 'screenshare.start', url });
      } else {
        emit({ event: 'screenshare.error', message: "screenshare.start requires 'url' or 'port'" });
      }

    } else if (command === 'screenshare.stop') {
      // NOTE: do NOT clear tunnelClient.screensharePort here — FirstCall's
      // browser may have in-flight /screenshare/* fetches, and clearing the
      // port would route them to uiPort (avatar template), producing garbage.
      // Cleared in the screenshare.stopped event handler instead.
      await safeSend({ type: 'screenshare.stop' });

    } else if (command === 'screenshare.swap') {
      // Atomic swap: stop the current screenshare, wait for FirstCall to confirm
      // stop, then start the new one with a cache-busted URL.
      const newUrl = cmd.url || '';
      const newPort = cmd.port || 0;
      if (!newUrl && !newPort) {
        emit({ event: 'screenshare.error',
               message: "screenshare.swap requires 'url' or 'port'" });
        return;
      }
      if (newPort && tunnelClient && tunnelBaseUrl) {
        const reachable = await isPortReachable(newPort);
        if (!reachable) {
          emit({ event: 'screenshare.error',
                 message: `localhost:${newPort} is not reachable. Is your local server running?` });
          return;
        }
      }
      if (screenshareState.active) {
        await safeSend({ type: 'screenshare.stop' });
        const confirmed = await screenshareState.waitStopped(5000);
        if (!confirmed) {
          emitErr('screenshare.swap: stop timeout (5s) — proceeding anyway');
        }
      }
      let finalUrl;
      if (newPort && tunnelClient && tunnelBaseUrl) {
        tunnelClient.screensharePort = newPort;
        finalUrl = cacheBustedUrl(tunnelBaseUrl + '/screenshare/');
        emitErr(`Screenshare swapped to localhost:${newPort}`);
      } else {
        // External URL — pass through unchanged. See comment in screenshare.start.
        finalUrl = newUrl;
      }
      screenshareState.markStarting(tunnelClient && tunnelBaseUrl ? newPort : 0);
      await safeSend({ type: 'screenshare.start', url: finalUrl });
    }
  }

  // The tunnel is back after a network drop: share the local page again if it was
  // being shared (a page loaded during the drop shows an error and does not reload
  // by itself). Once per drop.
  async function reshareAfterDrop() {
    const state = screenshareState;
    if (!state.active || !state.port) return; // nothing shared, or a public URL, which doesn't use the tunnel
    const starts = state.starts;
    while (state.botAway || !(await socketAnswers(ws))) { // needs the command line and the bot
      if (done) return;
      await sleep(1000);
    }
    await state.run(async () => {
      // The agent stopped it or shared something else meanwhile?
      if (done || !state.active || !state.port || state.starts !== starts) return;
      const port = state.port;
      if (!(await isPortReachable(port))) {
        emit({ event: 'screenshare.error', message: `localhost:${port} is not reachable. Is your local server running?` });
        return;
      }
      emitErr(`Connection is back — sharing localhost:${port} again`);
      state.resharing = true;
      try {
        const stopped = state.waitStopped(5000);
        await safeSend({ type: 'screenshare.stop' });
        if (!(await stopped)) emitErr('re-share: stop timeout (5s) — proceeding anyway');
        tunnelClient.screensharePort = port;
        state.markStarting(port);
        await safeSend({ type: 'screenshare.start', url: cacheBustedUrl(tunnelBaseUrl + '/screenshare/') });
      } finally {
        state.resharing = false;
      }
    });
  }
  if (tunnelClient) tunnelClient.onReconnect = reshareAfterDrop;

  // ── Stdin reader ──
  const rl = createInterface({ input: process.stdin });
  rl.on('line', async (line) => {
    let cmd;
    try { cmd = JSON.parse(line.trim()); } catch { return; }
    if (!cmd || typeof cmd !== 'object') return;
    // Accept both the `command` shorthand and the raw API `type` form; resolve
    // aliases (e.g. meeting.mic -> mic). See stdin-commands.js.
    const command = stdinCommandName(cmd);
    const requestId = cmd.request_id || '';

    // Realtime: the bot talks by itself; only inject.natural, voice.context_update
    // and tasks.set steer it. Everything else voice-related is refused here.
    if (opts.realtime && REALTIME_REFUSED.includes(command)) {
      emitCommandError(command, REALTIME_REFUSED_MSG, requestId);
      if (command === 'tts.speak') emit({ event: 'tts.error', reason: 'not_in_realtime', message: REALTIME_REFUSED_MSG });
      return;
    }

    // Voice intelligence commands: collaborative / realtime. Forwarded as-is;
    // the reply is the backend's command.ack / command.error.
    if (VOICE_COMMANDS.includes(command)) {
      if (opts.collaborative || opts.realtime) {
        await safeSend(voiceCommandPayload(cmd, command));
      } else {
        emitCommandError(command, `${command} needs --voice-strategy collaborative or realtime`, requestId);
      }
      return;
    }

    // Collaborative: voice intelligence is the bot's voice.
    if (opts.collaborative && command === 'tts.speak') {
      emitCommandError(command, 'In collaborative mode the bot speaks through voice intelligence: '
        + 'use inject.verbatim (exact words) or inject.natural.', requestId);
      return;
    }

    // Auto-thinking cleanup: any agent activity ends the thinking state set
    // by the VAD callback. tts.speak / set_state cancel silently (their own
    // visual takes over); other commands cancel AND broadcast listening (no
    // own visual). screenshot is a data-gathering input — leave thinking.
    if (!autoThinking) {
      // collaborative — no auto-thinking
    } else if (command === 'tts.speak' || command === 'set_state') {
      autoThinking.cancelSilent();
    } else if (command === 'send_chat' || command === 'screenshare.start' ||
               command === 'screenshare.stop' || command === 'screenshare.swap' ||
               command === 'webpage.open' || command === 'webpage.close' ||
               command === 'raise_hand' || command === 'mic' || command === 'leave') {
      await autoThinking.cancelAndClear();
    }

    if (command === 'tts.speak') {
      emitCommandAck(command, requestId);
      // Sanitize + sentence-split. Multi-sentence text becomes N backend
      // tts.speaks for pipelined Kokoro synthesis; the event loop aggregates
      // the N backend tts.done events into ONE tts.done back to the agent.
      // Single-sentence text bypasses the queue and forwards as today.
      const text = sanitizeTtsText(cmd.text);
      const sentences = splitSentences(text);
      const voice = cmd.voice || opts.voice;
      const speed = cmd.speed || 1.0;
      if (sentences.length === 0) {
        emit({ event: 'tts.done' });
      } else if (sentences.length === 1) {
        enqueueTts({ type: 'tts.speak', text: sentences[0], voice, speed });
      } else {
        batchQueue.push({ expected: sentences.length, received: 0, createdAt: Date.now() });
        for (const sentence of sentences) {
          enqueueTts({ type: 'tts.speak', text: sentence, voice, speed });
        }
      }

    } else if (command === 'send_chat') {
      emitCommandAck(command, requestId);
      const msgText = cmd.message || '';
      // Track sent chat so we can suppress its echo when it bounces back via
      // FirstCall as a chat.message event. ADD before forward so the echo
      // always finds an entry to consume — see chat.message handler below.
      if (msgText) {
        sentChats.push(msgText);
        if (sentChats.length > SENT_CHATS_MAX) sentChats.shift();
      }
      const chat = { type: 'meeting.send_chat', message: msgText };
      if (requestId) chat.request_id = requestId; // comes back in chat.failed
      if (await safeSend(chat) && msgText) emitFile({ event: 'bot.chat', message: msgText, timestamp: now() });

    } else if (command === 'raise_hand') {
      emitCommandAck(command, requestId);
      await safeSend({ type: 'meeting.raise_hand' });

    } else if (command === 'mic') {
      emitCommandAck(command, requestId);
      armMicResult(cmd.action || 'on');
      await safeSend({ type: 'meeting.mic', action: cmd.action || 'on' });

    } else if (command === 'screenshot') {
      emitCommandAck(command, requestId);
      await safeSend({ type: 'screenshot.take', request_id: requestId || 'screenshot' });

    } else if (['screenshare.start', 'screenshare.stop', 'screenshare.swap'].includes(command)) {
      emitCommandAck(command, requestId);
      await screenshareState.run(() => screenshareCommand(command, cmd)); // waits for a re-share after a drop to finish

    } else if (command === 'webpage.open') {
      emitCommandAck(command, requestId);
      const port = cmd.port || 0;
      if (port && tunnelClient && tunnelBaseUrl) {
        tunnelClient.webpagePort = port;
        const webpageUrl = tunnelBaseUrl + '/webpage/';
        emitErr(`Webpage tunneling localhost:${port}`);
        emit({ event: 'webpage.opened', url: webpageUrl });
      } else {
        emit({ event: 'webpage.error', message: "webpage.open requires 'port' and an active tunnel" });
      }

    } else if (command === 'webpage.close') {
      emitCommandAck(command, requestId);
      if (tunnelClient) tunnelClient.webpagePort = 0;
      emit({ event: 'webpage.closed' });

    } else if (command === 'set_state') {
      emitCommandAck(command, requestId);
      await safeSend({ type: 'voice.state_update', state: cmd.state || 'listening' });

    } else if (command === 'tasks.set') {
      emitCommandAck(command, requestId);
      // Update the work-in-progress task list. Avatar template polls
      // /tasks.json every 2s and renders below the status. Independent of
      // all state machines — separate UI layer for "what the bot is working
      // on" alongside the voice state. Cap at 3 items, 30 chars each.
      const rawTasks = Array.isArray(cmd.tasks) ? cmd.tasks : [];
      const tasks = rawTasks.slice(0, 3).map(t => String(t).slice(0, 30));
      if (templateState) {
        templateState.currentTasks = tasks;
      }
      // The realtime voice answers "what are you working on?" from it.
      if (opts.realtime) await safeSend({ type: 'tasks.set', tasks: rawTasks.slice(0, 10) });

    } else if (command === 'leave') {
      emitCommandAck(command, requestId);
      await safeSend({ type: 'meeting.leave' });
      done = true;
      await makeSureCallEnded({ apiBase: API_BASE, apiKey: API_KEY, callId, log: emitErr });
      cleanup();
    } else {
      emitCommandError(command || '<missing>', 'unknown bridge stdin command', requestId);
    }
  });

  function shareFirstScreen() {
    if (!firstScreen) return;
    const port = firstScreen;
    firstScreen = 0; // once
    screenshareState.run(() => screenshareCommand('screenshare.start', { port }));
  }

  function botIsIn(event, from) {
    const told = ready;
    if (from === 'state' && told) return;
    ready = from;
    if (told === 'state') return; // both arrived: the agent knows already
    emit(botReadyEvent(event, callId));
    emitErr('Bot joined the meeting' + (event.zoom_name ? ` on behalf of ${event.zoom_name}` : ''));
  }

  // ── Wire up WebSocket event handlers ──
  function wireWS(socket) {
    keepAlive(socket);
    socket.on('open', () => emitErr('WebSocket connected'));

    socket.on('message', async (data) => {
      if (done) return;
      let event;
      try { event = JSON.parse(data.toString()); } catch { return; }
      const eventType = event.event || event.type || '';

      if (eventType === 'call.bot_joining_meeting') {
        emit({ event: 'call.bot_joining_meeting', call_id: callId, detail: event.detail || '' });
        emitErr(`Bot joining meeting (${event.detail || ''})`);
      } else if (eventType === 'call.bot_waiting_room') {
        emit({ event: 'call.bot_waiting_room', call_id: callId });
        emitErr('Bot is in the waiting room — waiting to be admitted');
      } else if (eventType === 'call.bot_ready') {
        botIsIn(event, 'event');
        shareFirstScreen();
      } else if (eventType === 'call.state') {
        // Sent on every connect, so it also tells us when we missed call.bot_ready.
        if (event.status === 'bot_ready') {
          botIsIn(event, 'state');
          shareFirstScreen();
        }
      } else if (eventType === 'call.zoom_rejoining') {
        // Zoom: the person the bot joined for left; Zoom removed the bot.
        screenshareState.botAway = true;
        emit({ event: 'call.zoom_rejoining', call_id: callId, rejoin_until: event.rejoin_until || '' });
        emitErr('Zoom: the person the bot joined for left; the bot is out and rejoins when they are back (up to 5 minutes)');
      } else if (eventType === 'call.zoom_rejoined') {
        screenshareState.botAway = false;
        emit({ event: 'call.zoom_rejoined', call_id: callId, zoom_name: event.zoom_name || '' });
        emitErr('Zoom: the bot is back in the meeting');
      } else if (eventType === 'call.reservation') {
        // Only with --reservation-id: claimed = fast reserved start, else a normal start.
        emit({ event: 'call.reservation', call_id: callId, reservation_id: event.reservation_id || '', result: event.result || '' });
        emitErr(`Reservation: ${event.result || ''}`);
      } else if (eventType === 'participant.joined') {
        const p = event.participant || {};
        const name = p.name || event.name || 'Unknown';
        participants.add(name);
        emit({ event: 'participant.joined', name });
        emitErr(`Participant joined: ${name}`);
        if (!greeted && !opts.collaborative && !opts.realtime && name.toLowerCase() !== botNameLower) {
          greeted = true;
          emit({
            event: 'greeting.prompt', participant: name,
            hint: `${name} joined. Introduce yourself and greet them via tts.speak. Active participation is the default — do not stay silent.`,
          });
        }
      } else if (eventType === 'participant.left') {
        const p = event.participant || {};
        const name = p.name || event.name || 'Unknown';
        participants.delete(name);
        emit({ event: 'participant.left', name });
      } else if (eventType === 'transcript.final' && opts.realtime) {
        // Realtime: each line is already a whole utterance (the backend detects them);
        // agent.request carries them. Live lines: --output file, stdout on request.
        const speakerObj = event.speaker || {};
        const speaker = typeof speakerObj === 'object' ? (speakerObj.name || 'Unknown') : String(speakerObj);
        const text = (event.text || '').trim();
        if (!text) return;
        const line = { event: 'user.message', speaker, text };
        emitTranscript(line, event.timestamp, opts.transcriptEvents);
      } else if (eventType === 'transcript.final') {
        // Drive the barge-in state machine: STT just decided utterance ended.
        bargeIn.onFinal();

        const speakerObj = event.speaker || {};
        const speaker = typeof speakerObj === 'object' ? (speakerObj.name || 'Unknown') : String(speakerObj);
        const text = (event.text || '').trim();
        // FirstCall does not transcribe bot audio — every transcript event is
        // from a human. We deliberately do NOT filter by speaker.name ==
        // botName: a participant who shares the bot's display name is still
        // a real human and the agent must hear them.
        if (!text) return;
        vad.onTranscriptFinal(speaker, text, event.timestamp);
      } else if (eventType === 'transcript.partial') {
        // Drive the barge-in state machine: STT detected speech.
        bargeIn.onPartial();

        const speakerObj = event.speaker || {};
        const speaker = typeof speakerObj === 'object' ? (speakerObj.name || 'Unknown') : String(speakerObj);
        vad.onTranscriptPartial(speaker, event.text || '');
      } else if (eventType === 'chat.message') {
        const sender = event.sender || 'Unknown';
        const message = event.message || '';
        if (!message) {
          // nothing to emit
        } else if (sender.toLowerCase() === botNameLower) {
          // Possible echo of our own outbound chat. Match by exact text + pop
          // on match so the next entry survives for a subsequent legit human
          // chat with the same text from a name-collision participant.
          const idx = sentChats.indexOf(message);
          if (idx !== -1) {
            sentChats.splice(idx, 1);
            // suppress (echo)
          } else {
            // bot-named participant sent a NEW chat — forward
            emitTranscript({ event: 'chat.received', sender, message }, event.timestamp);
          }
        } else {
          emitTranscript({ event: 'chat.received', sender, message }, event.timestamp);
        }
      } else if (eventType === 'screenshare.started') {
        screenshareState.markStarted();  // idempotent confirmation
        emit({ event: 'screenshare.started', url: event.url || '' });
        emitErr('Screenshare started');
      } else if (eventType === 'screenshare.stopped') {
        screenshareState.markStopped();  // unblocks any swap waiters
        if (tunnelClient) {
          // Now safe to clear — no more in-flight /screenshare/* fetches.
          tunnelClient.screensharePort = 0;
        }
        if (!screenshareState.resharing) {
          emit({ event: 'screenshare.stopped' });
          emitErr('Screenshare stopped');
        }
      } else if (eventType === 'screenshare.error') {
        screenshareState.markStopped();  // unblock waiters from a failed start/stop
        emit({ event: 'screenshare.error', message: event.message || 'unknown' });
        emitErr(`Screenshare error: ${event.message || ''}`);
      } else if (eventType === 'chat.failed') {
        emit(chatFailed(event, sentChats)); // chat.sent is not forwarded
      } else if (eventType === 'command.error' && event.command === 'meeting.send_chat') {
        emit(backendReply({ ...event, command: 'send_chat' }));
      } else if (eventType === 'meeting.mic.result') {
        emitMicResult(event);
      } else if (eventType === 'screenshot.result') {
        emit({ event: 'screenshot.result', data: event.data || '', width: event.width || 0, height: event.height || 0, request_id: event.request_id || '' });
      } else if (eventType === 'tts.started') {
        isSpeaking = true;
      } else if (eventType === 'tts.done') {
        isSpeaking = false;
        // Multi-sentence batch aggregation: decrement the head batch's
        // received count; emit ONE tts.done to agent only when received ==
        // expected. If batchQueue is empty, this is a single-sentence
        // passthrough (or a stray done after a cleared batch — accepted
        // noise per design).
        if (batchQueue.length > 0) {
          const entry = batchQueue[0];
          entry.received++;
          if (entry.received >= entry.expected) {
            batchQueue.shift();
            emit({ event: 'tts.done' });
          }
        } else {
          emit({ event: 'tts.done' });
        }
      } else if (eventType === 'tts.error') {
        isSpeaking = false;
        emit({ event: 'tts.error', reason: event.reason || 'unknown' });
        batchQueue.length = 0;  // tts.error terminates all pending batches
      } else if (eventType === 'tts.interrupted') {
        isSpeaking = false;
        // Bump interruptSeq so any pending ttsChain task with a lower seq
        // short-circuits instead of sending its (now-stale) tts.speak.
        // See enqueueTts above for the seq-check pattern.
        interruptSeq++;
        batchQueue.length = 0;  // tts.interrupted terminates all pending batches
        // Forward played / not_played sentence lists; agent decides what
        // to do next based on what the participant heard vs. what was cut.
        emit({
          event: 'tts.interrupted',
          reason: event.reason || 'user_speaking',
          played: event.played || [],
          not_played: event.not_played || [],
        });
        // Flip the avatar to "interrupted" (red). The page itself goes back to
        // "listening" after 3 s unless the next event comes first (auto-thinking
        // on user.message, backend auto-speaking on next tts.speak, set_state).
        // Realtime: the voice sets the avatar state itself.
        if (!opts.realtime) await safeSend({ type: 'voice.state_update', state: 'interrupted' });
      } else if ((eventType === 'command.ack' || eventType === 'command.error')
                 && (VOICE_COMMANDS.includes(event.command)
                     || (eventType === 'command.error' && event.command === 'tasks.set'))) {
        // ── Collaborative voice intelligence ── (the barge-in gate, raise-hand
        // and the red interrupted state above only act on tts.speak, so they
        // never run in collaborative.)
        emit(backendReply(event));
      } else if (eventType === 'voice.text') {
        const line = { event: 'voice.text', text: event.text || '' };
        // Realtime: stdout only on request, it is in agent.request's transcript anyway.
        emitTranscript(line, event.timestamp, !opts.realtime || opts.transcriptEvents);
      } else if (eventType === 'voice.state') {
        // Chatty (every state change) — only with --voice-events.
        if ((opts.collaborative || opts.realtime) && opts.voiceEvents) emit({ event: 'voice.state', state: event.state || '' });
      } else if (eventType === 'agent.request' && opts.realtime) {
        emit({ event: 'agent.request', request_id: event.request_id || '', question: event.question || '',
          transcript: event.transcript || [] });
      } else if (eventType === 'agent.leave_request' && opts.realtime) {
        emit({ event: 'agent.leave_request', request_id: event.request_id || '', reason: event.reason || '',
          hint: LEAVE_REQUEST_HINT });
      } else if (eventType === 'call.degraded' || eventType === 'call.recovered') {
        const out = { event: eventType, reason: event.reason || '' };
        if (eventType === 'call.degraded' && opts.collaborative) out.hint = DEGRADED_HINT;
        if (eventType === 'call.degraded' && opts.realtime) out.hint = REALTIME_DEGRADED_HINT;
        emit(out);
      } else if (eventType === 'call.max_duration_warning') {
        emit({ event: 'call.max_duration_warning', minutes_remaining: event.minutes_remaining || 5 });
        emitErr(`Warning: call will end in ${event.minutes_remaining || 5} minutes (max duration)`);
      } else if (eventType === 'call.credits_low') {
        emit({ event: 'call.credits_low', balance_microcents: event.balance_microcents || 0, estimated_minutes_remaining: event.estimated_minutes_remaining || 0 });
        emitErr(`Warning: credits low — estimated ${event.estimated_minutes_remaining || 0} minutes remaining`);
      } else if (eventType === 'call.ended') {
        const reason = event.reason || 'unknown';
        emit(callEndedEvent(event));
        emitErr(`Call ended: ${reason}` + (event.message ? ` — ${event.message}` : ''));
        done = true;
        cleanup();
      }
    });

    socket.on('close', async () => {
      if (done) return;
      emitErr('WebSocket disconnected, checking call status...');
      const newWs = await reconnectCall({ apiBase: API_BASE, apiKey: API_KEY, callId, isDone: () => done, log: emitErr });
      if (done) return; // the agent left meanwhile
      if (newWs) {
        ws = newWs;
        wireWS(ws);
        // A call.zoom_rejoined sent during the drop never reached us: don't wait for it.
        screenshareState.botAway = false;
        emitErr('Resuming event stream');
      } else {
        emit({ event: 'call.ended', reason: 'connection_lost' });
        emitErr('WebSocket reconnection failed — call ended');
        done = true;
        cleanup();
      }
    });

    socket.on('error', (err) => {
      if (!done) emitErr(`WebSocket error: ${err.message}`);
    });
  }

  wireWS(ws);

  // ── Periodic batch timeout (safety net) ──
  // If a multi-sentence batch hasn't completed in 60s — e.g., backend's
  // ttsQueue dropped a sentence silently on overflow — emit tts.error for
  // all pending batches and clear the queue. Prevents permanent deadlock.
  // Stale backend tts.done events arriving after a timed-out batch flow
  // through the single-sentence passthrough; accepted minor noise.
  const batchTimeoutInterval = setInterval(() => {
    if (batchQueue.length === 0) return;
    const now = Date.now();
    if (now - batchQueue[0].createdAt > 60000) {
      const count = batchQueue.length;
      emitErr(`tts batch timeout after 60s — aborting ${count} pending batches`);
      for (let i = 0; i < count; i++) {
        emit({ event: 'tts.error', reason: 'tts_timeout' });
      }
      batchQueue.length = 0;
    }
  }, 5000);

  function cleanup() {
    clearInterval(batchTimeoutInterval);
    vad.flush();
    rl.close();
    // Defensive clear — a final in-flight /tasks.json poll then returns empty.
    if (templateState) templateState.currentTasks = [];
    if (tunnelClient) tunnelClient.close();
    if (templateServer) templateServer.close();
    if (ws.readyState === WebSocket.OPEN) ws.close();
    setTimeout(() => process.exit(0), 500);
  }

  process.on('SIGINT', () => {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'meeting.leave' }));
    }
    done = true;
    cleanup();
  });
  process.on('SIGTERM', () => {
    done = true;
    cleanup();
  });
}

main();
