#!/usr/bin/env node
/**
 * AgentCall — Voice Bridge for AI Coding Agents (Node.js)
 *
 * This script bridges a meeting's audio I/O with an AI agent framework
 * (Claude Code, Cursor, Codex, Gemini CLI, etc.) via stdin/stdout.
 *
 * It is NOT a standalone agent. It has NO LLM. The agent framework that
 * spawns this script IS the LLM. This script is a thin communication layer:
 *
 *   stdout → agent framework: meeting events (transcripts, chat, participants)
 *   stdin  ← agent framework: commands (tts.speak, send chat, leave, raise hand)
 *
 * KEY FEATURES:
 *   - VAD coalescing: accumulates transcript.final events and emits a single
 *     user.message after a short cooldown anchored to the most recent final.
 *   - Barge-in prevention: tts.speak waits for silence before sending.
 *   - Chat I/O: agent can send and receive meeting chat messages.
 *   - Screenshot: agent can take a screenshot of the meeting view.
 *   - Raise hand: agent can raise the bot's hand before speaking.
 *   - Graceful exit: agent can leave the call.
 *
 * Usage:
 *     export AGENTCALL_API_KEY="ak_ac_your_key"
 *     node bridge.js "https://meet.google.com/abc-def-ghi"
 *
 *     # Custom bot name, voice, and VAD cooldown
 *     node bridge.js "https://meet.google.com/abc" --name "Claude" --voice af_bella --vad-timeout 2.0
 *
 * Collaborative voice strategy (--voice-strategy collaborative): voice
 * intelligence speaks for the bot. Speak with inject.verbatim / inject.natural
 * (tts.speak is rejected), steer with trigger.speak / voice.contribute /
 * voice.context_update. Each gets the backend's command.ack or command.error.
 * Extra stdout events: voice.text, call.degraded, call.recovered, and
 * voice.state with --voice-events.
 *
 * Realtime voice strategy (--voice-strategy realtime): a realtime voice model in
 * the cloud is the bot's voice; it answers simple things itself and asks you
 * only when needed: {"event": "agent.request", "request_id", "question",
 * "transcript": [lines since the previous request]}. Answer with inject.natural +
 * request_id (several per request: "final": false for status updates; "silent":
 * true for facts kept until asked). Also agent.leave_request. Realtime voice
 * commands: only inject.natural, voice.context_update, tasks.set; tts.speak, inject.verbatim,
 * trigger.speak and voice.contribute are refused with command.error. Live transcript lines go to the
 * --output file, and to stdout with --transcript-events.
 *
 * Reserved bot (--reservation-id res_..., booked with reserve.js): extra stdout
 * event {"event": "call.reservation", "result": "claimed" | ...}; claimed = fast start.
 *
 * Dependencies:
 *     npm install ws
 */

import { readFileSync, existsSync, appendFileSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';
import { createInterface } from 'readline';
import WebSocket from 'ws';
import { keepAlive, makeSureCallEnded, reconnectCall } from './reconnect.js';
import {
  chatFailed, SENT_CHATS_MAX,
  lineTime, stdinCommandName, VOICE_COMMANDS, DEGRADED_HINT,
  voiceCommandPayload, backendReply, collaborativeConfig,
  REALTIME_COMMANDS, REALTIME_DEGRADED_HINT, LEAVE_REQUEST_HINT, realtimeConfig,
  REALTIME_REFUSED, REALTIME_REFUSED_MSG,
  defaultStrategy, zoomOptions, botReadyEvent, callEndedEvent,
} from './stdin-commands.js';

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
    console.error('Usage: bridge.js <meet-url> [--name Agent] [--voice af_heart] [--vad-timeout 1.25]\n'
      + '  Collaborative: --voice-strategy collaborative [--trigger-words "juno,zuno"] [--context "..."]\n'
      + '                 [--barge-in-prevention on|off] [--voice voice.heart] [--voice-events]\n'
      + '  Realtime:      --voice-strategy realtime [--voice female.breezy] [--trigger-words ...] [--context "..."]\n'
      + '                 [--audience auto|one-on-one|team] [--search on|off] [--languages "Malayalam,English"]\n'
      + '                 [--interruption-loudness 55]\n'
      + '                 [--transcript-events] [--voice-events]\n'
      + '  Reserved bot:  --reservation-id res_... (booked with reserve.js, mode audio; fast join)\n'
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
    return opts;
  }
  const { collaborative, voice, error } = collaborativeConfig(opts);
  if (error) {
    console.error(error);
    process.exit(1);
  }
  opts.collaborative = collaborative;
  opts.realtime = null;
  opts.voice = voice;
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
// forwarded to the backend), and command.error for an unknown command. Lets an
// operator tell "the bridge received the line" from a shell/pipe delivery drop.
// request_id is echoed only when the caller supplied one. Mirrors
// _emit_command_ack / _emit_command_error in bridge.py.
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
    // → COOLDOWN: restart the cooldown; an earlier emit task (if any) keeps
    // waiting on the same idle latch and will pick up the longer pending
    // list when the cooldown finally fires.
    this._cancelCooldown();
    this.isIdle = false;
    this.cooldownTimer = setTimeout(() => this._cooldownFire(), this.cooldownMs);
    if (wasEmpty) {
      this.emitTask = this._waitAndEmit();
    }
  }

  onTranscriptPartial(speaker, text) {
    // → WAITING_FOR_FINAL: any cooldown is invalidated because the user
    // started speaking again. The buffered pending list is preserved.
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
    // Reset to IDLE and unblock any stuck waiters defensively.
    this.isIdle = true;
    const resolvers = this.idleResolvers;
    this.idleResolvers = [];
    resolvers.forEach(r => r());
  }
}

// ──────────────────────────────────────────────────────────────────────────────
// BARGE-IN STATE MACHINE
//
// Drives whether tts.speak is allowed to forward. Three states:
//
//   IDLE              — STT believes everyone is quiet; gate is open.
//   WAITING_FOR_FINAL — a transcript.partial fired and STT hasn't yet
//                       emitted a transcript.final for the utterance.
//                       Gate is locked until the final arrives.
//   COOLDOWN          — transcript.final fired; we wait COOLDOWN_MS to
//                       catch the user resuming. Any transcript.partial
//                       during cooldown cancels the timer and returns
//                       to WAITING_FOR_FINAL.
//
// Anchored to transcript.final (FirstCall STT's authoritative end-of-
// utterance signal, fires after ~600ms of silence) instead of partial-
// arrival timing, which was sensitive to network jitter and STT batching.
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
// GATE RAISE-HAND — see bridge.py source for the full design rationale.
// If a gated tts.speak waits >10s for the human to stop talking, politely
// raise the bot's hand. The lock around the tts dispatcher (ttsChain in
// JS) naturally limits this to one raise per locked window — only the
// chain head awaits the gate; queued tts.speaks find the gate IDLE
// when their turn comes (if the user has stopped). withAvatarState
// is false here (audio mode has no avatar to flip).
// ──────────────────────────────────────────────────────────────────────────────

class GateRaiseHand {
  constructor(send, withAvatarState = false) {
    // send = async (payload) => sends a JSON object over the WS to backend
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
// API CLIENT
// ──────────────────────────────────────────────────────────────────────────────

async function apiCall(method, path, body) {
  const url = `${API_BASE}${path}`;
  const opts = {
    method,
    headers: {
      'Authorization': `Bearer ${API_KEY}`,
      'Content-Type': 'application/json',
    },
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

  // ── Create call ──
  emitErr(`Creating call for: ${opts.meetURL}`);
  let call;
  try {
    const params = {
      meet_url: opts.meetURL,
      bot_name: opts.name,
      mode: 'audio',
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

  // ── VAD buffer ──
  const vad = new VADBuffer(opts.vadTimeout, (speaker, text, timestamp) => {
    emitTranscript({ event: 'user.message', speaker, text }, timestamp);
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
  // Audio mode — no avatar; only sends meeting.raise_hand if gate stays
  // locked >10s. Lock-based dedupe via ttsChain: only the chain head
  // awaits the gate, so at most one timer is armed at any time.
  const gateRaiseHand = new GateRaiseHand((payload) => safeSend(payload), false);

  let ttsChain = Promise.resolve();

  // ── Sentence-batch queue ──
  // Multi-sentence tts.speak from the agent is split into N backend tts.speaks
  // for pipelined Kokoro synthesis. Each batch entry tracks the expected vs.
  // received count of backend tts.done events; when balanced, ONE aggregated
  // tts.done is forwarded to the agent (matching the agent's 1:1 mental model
  // of tts.speak → tts.done). FIFO since the backend ttsQueue + ttsWorker is
  // FIFO. Cleared on tts.interrupted / tts.error. Single-sentence tts.speaks
  // bypass this queue entirely (passthrough). See tts.speak handler below.
  const batchQueue = [];

  function enqueueTts(payload) {
    ttsChain = ttsChain
      .then(async () => {
        // Barge-in gate via state machine — blocks until BargeInState
        // transitions back to IDLE (transcript.final + cooldown elapsed).
        gateRaiseHand.arm();
        try {
          await bargeIn.waitUntilIdle();
        } finally {
          gateRaiseHand.cancel();
        }
        if (done) return;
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
    // Allowed realtime commands go to the backend as-is; the reply is its
    // command.ack / command.error.
    if (opts.realtime && REALTIME_COMMANDS.includes(command)) {
      await safeSend(voiceCommandPayload(cmd, command));
      return;
    }

    // Voice intelligence commands: collaborative only. Forwarded as-is; the
    // reply is the backend's command.ack / command.error.
    if (VOICE_COMMANDS.includes(command)) {
      if (opts.collaborative) {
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

    if (command === 'tts.speak') {
      emitCommandAck(command, requestId);
      // Sanitize + sentence-split. Multi-sentence text becomes N backend
      // tts.speaks for pipelined Kokoro synthesis; the event loop aggregates
      // the N backend tts.done events into ONE tts.done back to the agent
      // (see batchQueue handling in the WS event loop below).
      // Single-sentence text bypasses the queue and forwards as today.
      const text = sanitizeTtsText(cmd.text);
      const sentences = splitSentences(text);
      const voice = cmd.voice || opts.voice;
      const speed = cmd.speed || 1.0;
      if (sentences.length === 0) {
        // Empty after sanitize — emit synthetic done so agent isn't stuck.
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

    socket.on('message', (data) => {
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
      } else if (eventType === 'call.state') {
        // Sent on every connect, so it also tells us when we missed call.bot_ready.
        if (event.status === 'bot_ready') botIsIn(event, 'state');
      } else if (eventType === 'call.zoom_rejoining') {
        // Zoom: the person the bot joined for left; Zoom removed the bot.
        emit({ event: 'call.zoom_rejoining', call_id: callId, rejoin_until: event.rejoin_until || '' });
        emitErr('Zoom: the person the bot joined for left; the bot is out and rejoins when they are back (up to 5 minutes)');
      } else if (eventType === 'call.zoom_rejoined') {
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
        emit({ event: 'tts.interrupted', reason: event.reason || 'user_speaking', sentence_index: event.sentence_index ?? -1, elapsed_ms: event.elapsed_ms || 0 });
        batchQueue.length = 0;  // tts.interrupted terminates all pending batches
      } else if ((eventType === 'command.ack' || eventType === 'command.error')
                 && (VOICE_COMMANDS.includes(event.command)
                     || (opts.realtime && REALTIME_COMMANDS.includes(event.command)))) {
        // ── Collaborative / realtime voice ── (the barge-in gate and
        // raise-hand only act on tts.speak, so they never run in collaborative.)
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
        emitErr('Resuming event stream');
      } else {
        emit({ event: 'call.ended', reason: 'connection_lost' });
        emitErr('WebSocket reconnection failed — call ended');
        done = true;
        cleanup();
      }
    });

    socket.on('error', (err) => {
      if (!done) {
        emitErr(`WebSocket error: ${err.message}`);
      }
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
