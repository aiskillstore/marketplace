#!/usr/bin/env python3
"""
AgentCall — Voice Bridge for AI Coding Agents

This script bridges a meeting's audio I/O with an AI agent framework
(Claude Code, Cursor, Codex, Gemini CLI, etc.) via stdin/stdout.

It is NOT a standalone agent. It has NO LLM. The agent framework that
spawns this script IS the LLM. This script is a thin communication layer:

  stdout → agent framework: meeting events (transcripts, chat, participants)
  stdin  ← agent framework: commands (tts.speak, send chat, leave, raise hand)

The agent framework processes transcripts as instructions (same as text input)
using its existing session context — no separate context loading needed.

KEY FEATURES:
  - VAD coalescing: accumulates transcript.final events and emits a single
    user.message after a short cooldown anchored to the most recent final.
    Handles slow speakers whose sentences are split by STT into multiple finals.
  - Chat I/O: agent can send and receive meeting chat messages (useful for
    sharing URLs, code snippets, or text that's hard to speak).
  - Raise hand: agent can raise the bot's hand before speaking.
  - Graceful exit: agent can leave the call, or the bridge exits when the
    call ends externally.

PROTOCOL (one JSON object per line, newline-delimited):

  stdout events (bridge → agent):
    {"event": "call.bot_joining_meeting", "call_id": "...", "detail": "joining"}
    {"event": "call.bot_waiting_room", "call_id": "..."}
    {"event": "call.bot_ready", "call_id": "..."}
    {"event": "call.reservation", "call_id": "...", "reservation_id": "res_...", "result": "claimed"}
    {"event": "participant.joined", "name": "Alice"}
    {"event": "participant.left", "name": "Bob"}
    {"event": "user.message", "speaker": "Alice", "text": "check the endpoint"}
    {"event": "chat.received", "sender": "Alice", "message": "here's the link: ..."}
    {"event": "command.ack", "command": "tts.speak"}
    {"event": "command.error", "command": "unknown", "message": "..."}
    {"event": "tts.done"}
    {"event": "call.ended", "reason": "left"}

  stdin commands (agent → bridge):
    {"command": "tts.speak", "text": "Health check returned OK", "voice": "af_heart"}
    {"command": "send_chat", "message": "Here's the URL: https://..."}
    {"command": "raise_hand"}
    {"command": "leave"}

    Raw API-style "type" names are accepted too, e.g.
    {"type": "tts.speak", "text": "Health check returned OK"}
    {"type": "meeting.mic", "action": "on"}

  Collaborative voice strategy (--voice-strategy collaborative): voice
  intelligence speaks for the bot. Speak with inject.verbatim / inject.natural
  (tts.speak is rejected), steer with trigger.speak / voice.contribute /
  voice.context_update. Each gets the backend's command.ack or command.error.
  Extra stdout events: voice.text, call.degraded, call.recovered, and
  voice.state with --voice-events.

  Realtime voice strategy (--voice-strategy realtime): a realtime voice model
  in the cloud is the bot's voice; it hears the meeting, answers simple things
  itself and asks you only when it needs you:
    {"event": "agent.request", "request_id": "req-1", "question": "...",
     "transcript": [{"speaker": "Alice", "text": "...", "ts": "..."}]}
  The transcript holds every line since the previous agent.request. Answer with
  inject.natural and the request_id (several per request are fine: a status
  update with "final": false, then the answer; "silent": true = a fact the bot
  keeps until asked). Also: agent.leave_request (the bot said goodbye: send
  leave if you agree). Realtime voice commands: only inject.natural,
  voice.context_update, tasks.set — tts.speak, inject.verbatim, trigger.speak
  and voice.contribute are refused with command.error. Live transcript lines
  (user.message, voice.text) go to the --output file as they arrive, and to
  stdout only with --transcript-events.

Usage:
    export AGENTCALL_API_KEY="ak_ac_your_key"
    python bridge.py "https://meet.google.com/abc-def-ghi"

    # Custom bot name, voice, and VAD cooldown
    python bridge.py "https://meet.google.com/abc" --name "Claude" --voice af_bella --vad-timeout 2.0

Dependencies:
    pip install aiohttp websockets
"""

import argparse
import asyncio
import json
import os
import sys
import threading
import time
from collections import deque
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

import aiohttp
import websockets


# ──────────────────────────────────────────────────────────────────────────────
# EMIT HELPERS
#
# All output goes to stdout as single-line JSON objects.
# The agent framework reads these as events.
# stderr is used for debug logging (not visible to agent).
# ──────────────────────────────────────────────────────────────────────────────

_output_file = None  # set by --output flag

def emit(event: dict):
    """Send an event to the agent framework via stdout (and optionally to a file)."""
    line = json.dumps(event)
    print(line, flush=True)
    if _output_file:
        try:
            with open(_output_file, "a") as f:
                f.write(line + "\n")
        except Exception:
            pass


def emit_err(msg: str):
    """Log to stderr (visible in terminal, not to agent framework)."""
    print(f"[bridge] {msg}", file=sys.stderr, flush=True)


def _fix_stdio_encoding():
    """Read the agent's commands as UTF-8 on every platform. Windows reads stdin in
    its ANSI code page (e.g. cp1252), which garbles non-English text (chat, tts.speak)
    or stops the reader. utf-8-sig also drops a byte-order mark some shells add.
    stdout/stderr keep their encoding (events are ASCII JSON) but no longer crash on
    characters it can't show (help text, log lines)."""
    for stream, kw in ((sys.stdin, {"encoding": "utf-8-sig", "errors": "replace"}),
                       (sys.stdout, {"errors": "replace"}), (sys.stderr, {"errors": "replace"})):
        try:
            stream.reconfigure(**kw)
        except (AttributeError, ValueError, OSError):
            pass


def _sanitize_tts_text(text: str) -> str:
    """Normalize em/en dashes to commas — Kokoro mispronounces them
    (reads U+2014 as "circumflex something" on some text paths).
    Pure replacement, no stripping; everything else passes through."""
    return text.replace("—", ", ").replace("–", ", ")


import re as _re

def _split_sentences(text: str) -> list:
    """Split text on sentence terminators (.!?) followed by whitespace,
    OR on newlines. Used by the bridge to break multi-sentence tts.speak
    into per-sentence backend dispatches: first audio reaches the meeting
    in <1s regardless of paragraph length, played/not_played boundaries
    stay exact, and the agent still receives one tts.done per tts.speak.
    Single-sentence text returns a 1-element list (passthrough)."""
    parts = _re.split(r'(?<=[.!?])\s+|\n+', text)
    return [s.strip() for s in parts if s.strip()]


_STDIN_TYPE_ALIASES = {
    # Raw API/WebSocket command names accepted on bridge.py stdin for
    # compatibility with references/api.md and the "Commands" section in
    # SKILL.md.  bridge.py historically documented the shorter "command"
    # names; accepting both removes a common no-op failure mode.
    "meeting.send_chat": "send_chat",
    "meeting.raise_hand": "raise_hand",
    "meeting.mic": "mic",
    "meeting.leave": "leave",
    "screenshot.take": "screenshot",
}


def _stdin_command_name(cmd: dict) -> str:
    """Return the bridge.py stdin command name.

    Preferred bridge shorthand:
      {"command": "tts.speak", ...}

    Raw API-compatible form also accepted:
      {"type": "tts.speak", ...}
      {"type": "meeting.mic", "action": "on"}
    """
    name = cmd.get("command") or cmd.get("type") or ""
    return _STDIN_TYPE_ALIASES.get(name, name)


def _emit_command_ack(command: str, request_id: str = ""):
    event = {"event": "command.ack", "command": command}
    if request_id:
        event["request_id"] = request_id
    emit(event)


def emit_file(event: dict):
    """Write an event to the --output file only (not stdout)."""
    if _output_file:
        try:
            with open(_output_file, "a") as f:
                f.write(json.dumps(event) + "\n")
        except Exception:
            pass


def _line_time(timestamp) -> str:
    """When a line was spoken, in milliseconds (the backend sends up to nanoseconds); "" if unknown."""
    if not isinstance(timestamp, str) or not _re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z", timestamp):
        return ""
    seconds, _, fraction = timestamp.rstrip("Z").partition(".")
    return f"{seconds}.{(fraction + '000')[:3]}Z"


def _now() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"


def emit_transcript(line: dict, timestamp, to_stdout: bool = True):
    """A line of the conversation: the --output file gets it with the time it was said (the time of
    writing if unknown), stdout without: every character there costs the agent tokens.
    Realtime: on stdout only with --transcript-events."""
    if to_stdout:
        print(json.dumps(line), flush=True)
    emit_file({**line, "timestamp": _line_time(timestamp) or _now()})


def _emit_command_error(command: str, message: str, request_id: str = ""):
    event = {"event": "command.error", "command": command, "message": message}
    if request_id:
        event["request_id"] = request_id
    emit(event)


# Collaborative voice strategy: commands handled by voice intelligence. The
# bridge forwards them as-is and stays silent; the backend replies with
# command.ack (delivered) or command.error with a reason.
VOICE_COMMANDS = ("inject.verbatim", "inject.natural", "trigger.speak",
                  "voice.contribute", "voice.context_update")
COLLABORATIVE_VOICES = ("voice.heart", "voice.bella", "voice.echo", "voice.eric")
# Realtime voice strategy: only these voice commands are forwarded; the bot talks by itself.
REALTIME_COMMANDS = ("inject.natural", "voice.context_update", "tasks.set")
# Refused in realtime by the bridge (they don't fit a bot that talks by itself).
REALTIME_REFUSED = ("tts.speak", "inject.verbatim", "trigger.speak", "voice.contribute")
REALTIME_REFUSED_MSG = ("Not available in realtime. Use inject.natural: with request_id to answer an "
                        "agent.request, without it to say something now.")
REALTIME_VOICES = ("female.breezy", "female.firm", "female.bright", "male.upbeat", "male.firm", "male.calm")
REALTIME_DEFAULT_VOICE = "female.breezy"


# Posting a chat message can take up to a minute while the bot shares its screen, so
# many can be waiting for their echo at once.
SENT_CHATS_MAX = 100
CHAT_NOT_CONFIRMED_HINT = "The message may have been posted. Don't resend it automatically."


def _emit_chat_failed(event: dict, sent_chats: deque):
    """A send_chat message was not posted (or not confirmed): tell the agent."""
    out = {"event": "chat.failed", "message": event.get("message", ""), "reason": event.get("reason", "unknown")}
    if event.get("request_id"):
        out["request_id"] = event["request_id"]
    if out["reason"] == "not_confirmed":
        out["hint"] = CHAT_NOT_CONFIRMED_HINT
    elif out["message"] in sent_chats:
        sent_chats.remove(out["message"])  # never posted: no echo will come
    emit(out)


def _emit_backend_reply(event: dict):
    """Forward the backend's command.ack / command.error for a voice command."""
    out = {"event": event.get("event") or event.get("type"), "command": event.get("command", "")}
    for key in ("reason", "message", "request_id"):
        if event.get(key):
            out[key] = event[key]
    emit(out)


# meeting.mic → meeting.mic.result: the command.ack only means "sent"; the
# result reports the bot's real mic state. One mic command at a time per call,
# so no request_id matching; no result within 5 s becomes a command.error.
_MIC_RESULT_TIMEOUT = 5.0
_mic_pending: dict = {}


def _arm_mic_result(action: str):
    old = _mic_pending.pop("timer", None)
    if old:
        old.cancel()

    async def _timeout():
        await asyncio.sleep(_MIC_RESULT_TIMEOUT)
        _mic_pending.clear()
        _emit_command_error("mic", "No mic result from the bot within 5s; the mic state is unknown.")

    _mic_pending["action"] = action
    _mic_pending["timer"] = asyncio.create_task(_timeout())


def _emit_mic_result(event: dict):
    timer = _mic_pending.pop("timer", None)
    if timer:
        timer.cancel()
    emit({
        "event": "meeting.mic.result",
        "action": _mic_pending.pop("action", ""),
        "muted": event.get("muted"),
        "noop": event.get("noop", False),
        "warning": event.get("warning"),
    })


# ──────────────────────────────────────────────────────────────────────────────
# CONFIGURATION
# ──────────────────────────────────────────────────────────────────────────────

_config_path = Path.home() / ".agentcall" / "config.json"
_config = {}
if _config_path.exists():
    try:
        _config = json.loads(_config_path.read_text(encoding="utf-8"))
    except (ValueError, OSError):
        pass

API_BASE = os.environ.get("AGENTCALL_API_URL", "") or _config.get("api_url", "") or "https://api.agentcall.dev"
API_KEY = os.environ.get("AGENTCALL_API_KEY", "") or _config.get("api_key", "")

if not API_KEY:
    emit_err("API key not found. Set AGENTCALL_API_KEY env var or save to ~/.agentcall/config.json")
    sys.exit(1)


# ──────────────────────────────────────────────────────────────────────────────
# VAD STATE MACHINE — coalesces fragmented transcript.final into user.message
#
# Problem: FirstCall's STT splits long utterances into multiple transcript.final
# events. A speaker who pauses mid-sentence gets split:
#   final: "Can you check the"      (1s gap)
#   final: "health endpoint"         (1s gap)
#   final: "and also the database"
#
# If we emit each final separately, the agent sees 3 separate instructions
# instead of one: "Can you check the health endpoint and also the database"
#
# Solution: a 3-state machine, structurally parallel to BargeInState below
# but kept as a separate instance with its own cooldown so the two timers
# can be tuned independently.
#
#   IDLE              — pending=[], no timer running
#   WAITING_FOR_FINAL — partial seen (or partial cancelled an earlier
#                       cooldown); no timer running, awaiting the next final
#   COOLDOWN          — final received, cooldown timer ticking. A new final
#                       restarts the cooldown (still buffering this utterance).
#                       A new partial cancels the cooldown and returns to
#                       WAITING_FOR_FINAL (user resumed). Cooldown expiry
#                       emits the buffered text as user.message.
#
# Why anchor the cooldown to transcript.final and not "any STT event":
#   - partials are noisy timing signals (mid-sentence batching, network jitter)
#   - transcript.final is FirstCall STT's authoritative end-of-utterance
#     signal (fires after ~600ms of detected silence)
#   - anchoring to final removes the partial-jitter noise from the gate
#
# Trade-off: a truly silent mid-utterance pause longer than the cooldown
# splits the utterance into two user.message events (no partial arrives
# during the pause to extend the cooldown). In practice most speakers
# produce filler noise / breath that triggers partials, so coalescing
# still works. If this turns out to bite, raise the cooldown.
#
# Failure mode: if a partial arrives without a follow-up final (STT bug,
# audio cut, network drop), the buffered text stays unemitted until either
# (a) the next genuine utterance's final + cooldown flushes everything
# together, or (b) flush() runs on call end. Same shape of "stuck waiting"
# trade-off as BargeInState; recovery is the same.
# ──────────────────────────────────────────────────────────────────────────────

class VADBuffer:
    """Accumulates transcript.final events and emits user.message after a
    cooldown anchored to the most recent final. See block comment above."""

    def __init__(self, cooldown: float = 1.25):
        self.cooldown = cooldown
        self.pending: list[str] = []
        self.speaker: str = "User"
        self.timestamp = None  # when the first pending piece was said
        self._cooldown_task: Optional[asyncio.Task] = None
        self._emit_task: Optional[asyncio.Task] = None
        # _idle is set when state == IDLE (cooldown elapsed). The emit task
        # awaits this; flipping it to set wakes the emit and delivers the
        # buffered utterance.
        self._idle = asyncio.Event()
        self._idle.set()
        self.on_complete = None  # callback: async fn(speaker, text, timestamp)

    def on_transcript_final(self, speaker: str, text: str, timestamp=None):
        """STT emitted end-of-utterance — append text and (re)start cooldown."""
        text = text.strip()
        if not text:
            return
        was_empty = not self.pending
        if was_empty:
            self.timestamp = timestamp
        self.pending.append(text)
        self.speaker = speaker
        # → COOLDOWN: restart the timer; an earlier emit task (if any) keeps
        # waiting on the same _idle Event and will pick up the longer pending
        # list when the cooldown finally fires.
        self._cancel_cooldown()
        self._idle.clear()
        self._cooldown_task = asyncio.create_task(self._cooldown_timer())
        if was_empty:
            self._emit_task = asyncio.create_task(self._wait_and_emit())

    def on_transcript_partial(self, speaker: str, text: str):
        """STT detected speech — cancel any running cooldown; await next final."""
        # → WAITING_FOR_FINAL: any cooldown is invalidated because the user
        # started speaking again. The buffered pending list is preserved.
        self._cancel_cooldown()
        self._idle.clear()

    def _cancel_cooldown(self):
        if self._cooldown_task and not self._cooldown_task.done():
            self._cooldown_task.cancel()
        self._cooldown_task = None

    async def _cooldown_timer(self):
        try:
            await asyncio.sleep(self.cooldown)
        except asyncio.CancelledError:
            return
        self._idle.set()  # → IDLE: wake the emit task

    async def _wait_and_emit(self):
        try:
            await self._idle.wait()
            if self.pending and self.on_complete:
                combined = " ".join(self.pending)
                speaker = self.speaker
                self.pending.clear()
                await self.on_complete(speaker, combined, self.timestamp)
        except asyncio.CancelledError:
            pass

    async def flush(self):
        """Force-emit any pending text (e.g., on call end)."""
        self._cancel_cooldown()
        if self._emit_task and not self._emit_task.done():
            self._emit_task.cancel()
        self._emit_task = None
        if self.pending and self.on_complete:
            combined = " ".join(self.pending)
            speaker = self.speaker
            self.pending.clear()
            await self.on_complete(speaker, combined, self.timestamp)
        # Reset to IDLE so a post-flush final (defensive) would behave sanely.
        self._idle.set()


# ──────────────────────────────────────────────────────────────────────────────
# BARGE-IN STATE MACHINE
#
# Drives whether tts.speak is allowed to forward. Three states:
#
#   IDLE              — STT believes everyone is quiet; gate is open.
#   WAITING_FOR_FINAL — a transcript.partial fired and STT hasn't yet
#                       emitted a transcript.final for the utterance.
#                       Gate is locked until the final arrives.
#   COOLDOWN          — transcript.final fired; we wait COOLDOWN_SECONDS
#                       to catch the user resuming. Gate is locked. Any
#                       transcript.partial during cooldown cancels the
#                       timer and returns to WAITING_FOR_FINAL.
#
# Why the explicit final signal beats partial-arrival timing:
#   - partial events can fire mid-sentence; their cadence is noisy
#   - network jitter delays partials, making time-since-last-partial
#     a poor proxy for "is the human still speaking right now"
#   - transcript.final is FirstCall STT's authoritative end-of-utterance
#     signal (fires after ~600ms of silence). Anchoring to final removes
#     the noise from the gate.
#
# The 30s SPEAKING fallback that earlier designs included is intentionally
# omitted — if the bot stays silent because state is stuck, the human will
# inevitably speak again, producing a final that transitions COOLDOWN → IDLE.
# Self-healing on any future final.
# ──────────────────────────────────────────────────────────────────────────────

class BargeInState:
    """STT-derived speaking-state machine. Gate is open iff state is IDLE."""

    COOLDOWN_SECONDS = 1.5

    def __init__(self):
        # Use an asyncio.Event for event-driven waits — wait_until_idle()
        # blocks with zero polling and resolves the moment the cooldown
        # timer flips state back to IDLE.
        self._idle = asyncio.Event()
        self._idle.set()  # start IDLE — first tts.speak fires immediately
        self._cooldown_task: Optional[asyncio.Task] = None

    def on_partial(self) -> None:
        """transcript.partial arrived — STT detected speech, lock the gate."""
        self._cancel_cooldown()
        self._idle.clear()

    def on_final(self) -> None:
        """transcript.final arrived — start the cooldown timer."""
        self._cancel_cooldown()
        self._idle.clear()
        self._cooldown_task = asyncio.create_task(self._cooldown_timer())

    async def _cooldown_timer(self):
        try:
            await asyncio.sleep(self.COOLDOWN_SECONDS)
        except asyncio.CancelledError:
            return
        self._idle.set()

    def _cancel_cooldown(self):
        if self._cooldown_task and not self._cooldown_task.done():
            self._cooldown_task.cancel()
        self._cooldown_task = None

    async def wait_until_idle(self):
        """Block until the gate is open. Returns immediately if already IDLE."""
        await self._idle.wait()


# ──────────────────────────────────────────────────────────────────────────────
# GATE RAISE-HAND — if a gated tts.speak waits >10s for the human to stop
# talking, politely raise the bot's hand to signal "I have something to say."
#
# Armed by forward_tts_with_gate before awaiting the BargeInState; cancelled
# in the finally when the gate opens. The lock around forward_tts_with_gate
# naturally limits this to one raise per locked window — only the tts.speak
# holding the lock awaits the gate; subsequent queued tts.speaks wait on
# the lock and find the gate IDLE when their turn comes (if the user has
# stopped). So a "batch" of queued tts.speaks during one user-talking
# window produces at most one raise_hand. If the user starts a NEW
# monologue later, the next queued tts.speak's timer arms fresh —
# allowing one more raise_hand for that new locked window.
#
# In bridge-visual (with_avatar_state=True), the timer also flips the
# avatar to "waiting_to_speak" so the visual matches. Last-write-wins:
# any subsequent agent set_state or backend auto-state overrides this.
# In bridge.py audio mode (no avatar), only the raise_hand is sent.
# ──────────────────────────────────────────────────────────────────────────────

class GateRaiseHand:
    """Raises the bot's hand if the barge-in gate stays locked >DELAY_SECONDS."""

    DELAY_SECONDS = 10.0

    def __init__(self, client: "APIClient", with_avatar_state: bool = False):
        self._client = client
        self._with_avatar_state = with_avatar_state
        self._task: Optional[asyncio.Task] = None

    def arm(self):
        """Start the timer. Cancels any prior timer (defensive)."""
        self._cancel_task()
        self._task = asyncio.create_task(self._fire_after_delay())

    def cancel(self):
        """Gate opened (or call ended) before timer fired — don't raise."""
        self._cancel_task()

    async def _fire_after_delay(self):
        try:
            await asyncio.sleep(self.DELAY_SECONDS)
        except asyncio.CancelledError:
            return
        await self._client.send({"type": "meeting.raise_hand"})
        if self._with_avatar_state:
            await self._client.send(
                {"type": "voice.state_update", "state": "waiting_to_speak"}
            )

    def _cancel_task(self):
        if self._task and not self._task.done():
            self._task.cancel()
        self._task = None


# ──────────────────────────────────────────────────────────────────────────────
# RECONNECTING
#
# A network drop does not end the call: the bot stays in the meeting. So the
# bridge keeps trying to come back until AgentCall says the call has ended.
# "Can't reach AgentCall" is never taken as "the call is over".
# ──────────────────────────────────────────────────────────────────────────────

# Waits between reconnect attempts (seconds); the last one repeats until the call has ended.
RETRY_DELAYS = [1, 2, 4, 8, 15]


def _retry_delay(attempt: int) -> int:
    return RETRY_DELAYS[min(attempt, len(RETRY_DELAYS) - 1)]


def _log_retry(attempt: int) -> bool:
    """Log the first attempts, then about every 5 minutes (a long outage must not flood stderr)."""
    return attempt < 5 or attempt % 20 == 0


def _handshake_status(exc: Exception) -> int:
    """HTTP status of a refused WebSocket handshake (websockets 12 through 17), 0 if it was something else."""
    return getattr(exc, "status_code", 0) or getattr(getattr(exc, "response", None), "status_code", 0) or 0


# ──────────────────────────────────────────────────────────────────────────────
# API CLIENT (minimal, inline — no external dependency beyond aiohttp)
# ──────────────────────────────────────────────────────────────────────────────

class APIClient:
    """Minimal AgentCall API client."""

    def __init__(self):
        self.session: Optional[aiohttp.ClientSession] = None
        self.ws: Optional[Any] = None
        self.left = False  # the agent asked to leave

    async def _get_session(self) -> aiohttp.ClientSession:
        if self.session is None or self.session.closed:
            self.session = aiohttp.ClientSession(
                headers={"Authorization": f"Bearer {API_KEY}"}
            )
        return self.session

    async def create_call(self, meet_url: str, bot_name: str,
                          max_duration: int = 0, alone_timeout: int = 0,
                          silence_timeout: int = 0, collaborative: dict = None,
                          realtime: dict = None, reservation_id: str = "",
                          zoom: dict = None) -> dict:
        session = await self._get_session()
        params = {
            "meet_url": meet_url,
            "bot_name": bot_name,
            "mode": "audio",
            "voice_strategy": "collaborative" if collaborative else "direct",
            "transcription": True,
        }
        if collaborative:
            params["collaborative"] = collaborative
        if realtime is not None:
            # The realtime voice hears and transcribes the meeting itself.
            params["voice_strategy"] = "realtime"
            params["transcription"] = False
            params["realtime"] = realtime
        if max_duration > 0:
            params["max_duration"] = max_duration
        if alone_timeout > 0:
            params["alone_timeout"] = alone_timeout
        if silence_timeout > 0:
            params["silence_timeout"] = silence_timeout
        if reservation_id:
            params["reservation_id"] = reservation_id
        if zoom:
            params["zoom"] = zoom
        async with session.post(f"{API_BASE}/v1/calls", json=params) as resp:
            if resp.status != 201:
                body = await resp.text()
                raise Exception(f"Create call failed ({resp.status}): {body}")
            return await resp.json()

    async def connect_ws(self, call_id: str):
        ws_url = API_BASE.replace("https://", "wss://").replace("http://", "ws://")
        uri = f"{ws_url}/v1/calls/{call_id}/ws?api_key={API_KEY}"
        self.ws = await websockets.connect(uri)
        return self.ws

    async def check_call_active(self, call_id: str) -> tuple:
        """Is the call still on? Returns (active, reason); reason "api_unreachable" = we don't know."""
        try:
            session = await self._get_session()
            async with session.get(f"{API_BASE}/v1/calls/{call_id}",
                                   timeout=aiohttp.ClientTimeout(total=10)) as resp:
                if resp.status == 404:
                    return False, "call_not_found"
                if resp.status in (401, 403):
                    return False, "unauthorized"
                if resp.status != 200:
                    return False, "api_unreachable"
                data = await resp.json()
                status = data.get("status", "")
                if status in ("ended", "error"):
                    return False, data.get("end_reason", status)
                return True, ""
        except Exception:
            return False, "api_unreachable"

    async def reconnect_ws(self, call_id: str, done: Optional[asyncio.Event] = None) -> bool:
        """Reconnect the WebSocket, retrying until it works (True) or the call has ended /
        the agent asked to leave (False)."""
        attempt = 0
        while True:
            delay = _retry_delay(attempt)
            if _log_retry(attempt):
                emit_err(f"WebSocket reconnecting in {delay}s (attempt {attempt + 1})...")
            try:
                await asyncio.wait_for((done or asyncio.Event()).wait(), timeout=delay)
                return False
            except asyncio.TimeoutError:
                pass
            attempt += 1
            active, reason = await self.check_call_active(call_id)
            if not active:
                if reason == "api_unreachable":
                    continue
                emit_err(f"Call no longer active: {reason}")
                return False
            try:
                await self.connect_ws(call_id)
                emit_err("WebSocket reconnected successfully")
                return True
            except Exception as e:
                if _handshake_status(e) in (404, 410):  # no live session for this call any more
                    emit_err("Call no longer active: session_gone")
                    return False
                if _log_retry(attempt):
                    emit_err(f"Reconnect attempt {attempt} failed: {e}")

    async def make_sure_call_ended(self, call_id: str):
        """After "leave". The bot normally leaves at once (up to 15 s if chat is still waiting), but the command is
        lost if we were offline or the bot wasn't connected yet, and an open call costs money: then end it ourselves."""
        waited = attempt = 0
        while True:
            active, reason = await self.check_call_active(call_id)
            if not active and reason != "api_unreachable":
                return
            if active and waited >= 20:
                try:
                    session = await self._get_session()
                    async with session.delete(f"{API_BASE}/v1/calls/{call_id}", timeout=aiohttp.ClientTimeout(total=10)):
                        pass
                except Exception as e:
                    emit_err(f"Ending the call failed: {e}")
            if not active and _log_retry(attempt):
                emit_err("Can't reach AgentCall to end the call, trying again...")
            delay = 1 if active else _retry_delay(attempt)
            attempt += 0 if active else 1
            waited += delay
            await asyncio.sleep(delay)

    async def send(self, command: dict):
        """Send with automatic retry on transient errors (e.g. WS reconnect window).
        Retries up to 3 times with exponential backoff. Logs drop to stderr if all fail."""
        for attempt in range(3):
            try:
                if self.ws:
                    await self.ws.send(json.dumps(command))
                    return True
            except Exception as e:
                emit_err(f"send failed (attempt {attempt + 1}/3): {e}")
                await asyncio.sleep(0.5 * (attempt + 1))
        emit_err(f"dropped command after 3 failures: {command.get('type', '?')}")
        return False

    async def close(self):
        if self.ws:
            await self.ws.close()
        if self.session and not self.session.closed:
            await self.session.close()


# ──────────────────────────────────────────────────────────────────────────────
# STDIN READER
#
# Reads commands from the agent framework via stdin.
# Each command is a single-line JSON object.
#
# Supported commands:
#   tts.speak  — speak text in the meeting via TTS
#   send_chat  — send a text message in the meeting chat
#   raise_hand — raise the bot's hand in the meeting
#   leave      — gracefully leave the meeting
# ──────────────────────────────────────────────────────────────────────────────

async def read_stdin(client: APIClient, done_event: asyncio.Event,
                     batch_queue: deque,
                     barge_in: "BargeInState" = None,
                     sent_chats: deque = None,
                     gate_raise_hand: "GateRaiseHand" = None,
                     collaborative: bool = False,
                     realtime: bool = False):
    """Read commands from agent framework and forward to AgentCall.

    Includes barge-in prevention: tts.speak waits for the BargeInState to
    return to IDLE before sending. The gate is non-blocking with respect to
    OTHER commands — every tts.speak is dispatched as a background task that
    acquires a TTS-only lock, waits on the state machine, then forwards.
    Meanwhile send_chat / raise_hand / mic / screenshot / leave continue to
    be processed inline. Multiple tts.speak commands stay in the order the
    agent sent them (the lock serializes them) so the agent's mental model
    is preserved.

    Uses a daemon thread with blocking sys.stdin.readline() + asyncio.Queue for
    cross-platform compatibility (asyncio.connect_read_pipe is broken on Windows
    per CPython issue #71019). Latency is sub-millisecond on all platforms.
    """
    loop = asyncio.get_running_loop()
    queue: asyncio.Queue = asyncio.Queue()

    # ── TTS dispatcher (non-blocking gate) ──
    # tts_lock serializes tts.speak forwards so the agent's ordering survives.
    # pending_tts holds task refs so they aren't GC'd before completion (per
    # asyncio.create_task docs — tasks weakly referenced by the event loop
    # can otherwise be collected mid-flight).
    tts_lock = asyncio.Lock()
    pending_tts: set = set()

    async def forward_tts_with_gate(payload: dict):
        async with tts_lock:
            # Barge-in gate via state machine (see BargeInState above). We
            # block on the IDLE event — zero polling — and the event flips
            # the moment STT fires a final + the cooldown elapses.
            if barge_in is not None:
                if gate_raise_hand is not None:
                    gate_raise_hand.arm()
                try:
                    await barge_in.wait_until_idle()
                finally:
                    if gate_raise_hand is not None:
                        gate_raise_hand.cancel()
            if done_event.is_set():
                return
            if await client.send(payload):
                # Only in the file (the agent knows its own words): for the transcript.
                emit_file({"event": "bot.said", "text": payload["text"], "timestamp": _now()})

    def schedule_tts(payload: dict):
        task = asyncio.create_task(forward_tts_with_gate(payload))
        pending_tts.add(task)
        task.add_done_callback(pending_tts.discard)

    def reader_thread():
        while not done_event.is_set():
            try:
                line = sys.stdin.readline()
            except Exception:
                break
            if not line:
                # EOF — signal the consumer by pushing a sentinel.
                loop.call_soon_threadsafe(queue.put_nowait, None)
                break
            loop.call_soon_threadsafe(queue.put_nowait, line)

    threading.Thread(target=reader_thread, daemon=True).start()

    try:
        while not done_event.is_set():
            try:
                line = await asyncio.wait_for(queue.get(), timeout=1.0)
            except asyncio.TimeoutError:
                continue
            if line is None:
                break  # EOF

            try:
                cmd = json.loads(line.strip())
            except json.JSONDecodeError:
                continue
            if not isinstance(cmd, dict):
                continue

            command = _stdin_command_name(cmd)
            request_id = cmd.get("request_id", "")

            # Realtime: the bot talks by itself; only inject.natural, voice.context_update
            # and tasks.set steer it. Everything else voice-related is refused here.
            if realtime and command in REALTIME_REFUSED:
                _emit_command_error(command, REALTIME_REFUSED_MSG, request_id)
                if command == "tts.speak":
                    emit({"event": "tts.error", "reason": "not_in_realtime", "message": REALTIME_REFUSED_MSG})
                continue
            # Allowed realtime commands go to the backend as-is; the reply is its
            # command.ack / command.error.
            if realtime and command in REALTIME_COMMANDS:
                forward = {k: v for k, v in cmd.items() if k != "command"}
                forward["type"] = command
                await client.send(forward)
                continue

            # Voice intelligence commands: collaborative only. Forwarded as-is;
            # the reply is the backend's command.ack / command.error.
            if command in VOICE_COMMANDS:
                if collaborative:
                    forward = {k: v for k, v in cmd.items() if k != "command"}
                    forward["type"] = command
                    await client.send(forward)
                else:
                    _emit_command_error(command, f"{command} needs --voice-strategy collaborative or realtime", request_id)
                continue

            # Collaborative: voice intelligence is the bot's voice.
            if collaborative and command == "tts.speak":
                _emit_command_error(command, "In collaborative mode the bot speaks through voice "
                                    "intelligence: use inject.verbatim (exact words) or inject.natural.",
                                    request_id)
                continue

            if command == "tts.speak":
                _emit_command_ack(command, request_id)
                # Sanitize + sentence-split. Multi-sentence text becomes N
                # backend tts.speaks for pipelined Kokoro synthesis; the run_bridge
                # event loop aggregates the N backend tts.done events into ONE
                # tts.done back to the agent (see batch_queue handling below).
                # Single-sentence text bypasses the queue and forwards as today.
                text = _sanitize_tts_text(cmd.get("text", ""))
                sentences = _split_sentences(text)
                voice = cmd.get("voice", "af_heart")
                speed = cmd.get("speed", 1.0)
                if not sentences:
                    # Empty after sanitize — emit synthetic done so the agent
                    # isn't stuck waiting for a terminal event.
                    emit({"event": "tts.done"})
                elif len(sentences) == 1:
                    schedule_tts({
                        "type": "tts.speak",
                        "text": sentences[0],
                        "voice": voice,
                        "speed": speed,
                    })
                else:
                    batch_queue.append({
                        "expected": len(sentences),
                        "received": 0,
                        "created_at": time.time(),
                    })
                    for sentence in sentences:
                        schedule_tts({
                            "type": "tts.speak",
                            "text": sentence,
                            "voice": voice,
                            "speed": speed,
                        })

            elif command == "send_chat":
                _emit_command_ack(command, request_id)
                # Send a text message in the meeting chat.
                # Useful for: URLs, code snippets, emails, anything hard to speak.
                msg_text = cmd.get("message", "")
                # Track sent chat so we can suppress its echo when it bounces
                # back via FirstCall as a chat.message event. ADD before forward
                # so the echo always finds an entry to consume — see chat.message
                # handler below for the matching pop-on-match logic.
                if sent_chats is not None and msg_text:
                    sent_chats.append(msg_text)
                chat = {"type": "meeting.send_chat", "message": msg_text}
                if request_id:
                    chat["request_id"] = request_id  # comes back in chat.failed
                if await client.send(chat) and msg_text:
                    emit_file({"event": "bot.chat", "message": msg_text, "timestamp": _now()})

            elif command == "raise_hand":
                _emit_command_ack(command, request_id)
                # Raise the bot's hand in the meeting.
                # Useful to signal the agent wants to speak in group meetings.
                await client.send({
                    "type": "meeting.raise_hand",
                })

            elif command == "mic":
                _emit_command_ack(command, request_id)
                # Mute/unmute/toggle the bot's microphone.
                # Useful when the bot joins muted in a large group meeting.
                # Action: "on" (unmute, default), "off" (mute), "toggle" (flip state).
                action = cmd.get("action", "on")
                _arm_mic_result(action)
                await client.send({
                    "type": "meeting.mic",
                    "action": action,
                })

            elif command == "screenshot":
                _emit_command_ack(command, request_id)
                # Take a screenshot of the meeting view.
                # Captures what the bot sees: participant grid, shared screen, presentation.
                await client.send({
                    "type": "screenshot.take",
                    "request_id": request_id or "screenshot",
                })

            elif command == "leave":
                _emit_command_ack(command, request_id)
                # Gracefully leave the meeting.
                await client.send({
                    "type": "meeting.leave",
                })
                client.left = True
                done_event.set()
            else:
                _emit_command_error(command or "<missing>", "unknown bridge stdin command", request_id)

    except asyncio.CancelledError:
        pass


# ──────────────────────────────────────────────────────────────────────────────
# EVENT LOOP
#
# Connects to the meeting WebSocket and processes events.
# Events are translated to a simplified protocol for the agent framework.
#
# The agent framework receives clean, simple events:
#   user.message  — user finished speaking (VAD-buffered, complete utterance)
#   chat.received — user sent a chat message
#   participant.joined/left — people entering/leaving
#   tts.done — bot finished speaking (agent can speak again)
#   call.ended — meeting is over
# ──────────────────────────────────────────────────────────────────────────────

async def run_bridge(meet_url: str, bot_name: str, voice: str, vad_timeout: float,
                     max_duration: int = 0, alone_timeout: int = 0, silence_timeout: int = 0,
                     collaborative: dict = None, voice_events: bool = False,
                     realtime: dict = None, transcript_events: bool = False,
                     reservation_id: str = "", zoom: dict = None):
    """Main bridge loop. collaborative = the call's collaborative config
    (voice intelligence speaks for the bot), None for direct. realtime = the
    realtime config (a realtime voice model speaks; agent.request asks the
    agent), None otherwise."""
    client = APIClient()
    done = asyncio.Event()

    # ── Create call ──
    emit_err(f"Creating call for: {meet_url}")
    try:
        call = await client.create_call(meet_url, bot_name,
                                        max_duration=max_duration,
                                        alone_timeout=alone_timeout,
                                        silence_timeout=silence_timeout,
                                        collaborative=collaborative,
                                        realtime=realtime,
                                        reservation_id=reservation_id,
                                        zoom=zoom)
    except Exception as e:
        emit({"event": "error", "message": str(e)})
        await client.close()
        return

    call_id = call["call_id"]
    emit_err(f"Call created: {call_id}")
    # The backend may adjust the name to what the meeting platform accepts
    # (e.g. Microsoft Teams: letters, numbers, spaces and - _ . only); the bot
    # joins under the returned name, so own-name matching uses it too.
    used_name = call.get("bot_name") or bot_name
    created = {"event": "call.created", "call_id": call_id, "status": call.get("status", "")}
    if used_name != bot_name:
        created["bot_name"] = used_name
        created["bot_name_requested"] = bot_name
        emit_err(f"Bot joins as \"{used_name}\" (the meeting platform does not support some characters of \"{bot_name}\")")
        bot_name = used_name
    emit(created)

    # ── Set up VAD buffer ──
    vad = VADBuffer(cooldown=vad_timeout)

    async def on_user_complete(speaker: str, text: str, timestamp=None):
        """Called when VAD confirms user is done speaking."""
        emit_transcript({"event": "user.message", "speaker": speaker, "text": text}, timestamp)

    vad.on_complete = on_user_complete

    # ── Connect WebSocket ──
    try:
        ws = await client.connect_ws(call_id)
    except Exception as e:
        # The call is already open: keep trying, like after a network drop.
        emit_err(f"WebSocket connection failed: {e}")
        if not await client.reconnect_ws(call_id):
            emit({"event": "call.ended", "reason": "connection_lost"})
            await client.close()
            return
        ws = client.ws

    emit_err("WebSocket connected")

    # ── Barge-in state machine ──
    # Three states (IDLE / WAITING_FOR_FINAL / COOLDOWN) driven by
    # transcript.partial and transcript.final events from FirstCall. Gate
    # is open only in IDLE. read_stdin's TTS dispatcher awaits this.
    barge_in = BargeInState()

    # ── Echo suppression for outbound chat ──
    # FirstCall echoes our own chat back as chat.message events. Without this,
    # the agent would see its own send_chat replayed as chat.received. Filtering
    # by sender == bot_name alone is wrong — it drops legit human chat from
    # participants who happen to share the bot's display name. We instead match
    # on (sender == bot AND text equals something we just sent), with pop-on-
    # match so each outbound chat consumes exactly one echo. The
    # echo comes once the message is posted.
    sent_chats: deque = deque(maxlen=SENT_CHATS_MAX)

    # ── Gate raise-hand ──
    # Audio mode has no avatar — only raise_hand fires (no voice.state_update).
    gate_raise_hand = GateRaiseHand(client, with_avatar_state=False)

    # ── Sentence-batch queue ──
    # Multi-sentence tts.speak from the agent is split into N backend tts.speaks
    # for pipelined Kokoro synthesis. Each batch entry tracks the expected vs.
    # received count of backend tts.done events; when balanced, ONE aggregated
    # tts.done is forwarded to the agent (matching the agent's 1:1 mental model
    # of tts.speak → tts.done). FIFO since the backend ttsQueue + ttsWorker is
    # FIFO. Cleared on tts.interrupted / tts.error. Single-sentence tts.speaks
    # bypass this queue entirely (passthrough). See read_stdin tts.speak handler.
    batch_queue: deque = deque()

    # ── Start stdin reader ──
    stdin_task = asyncio.create_task(read_stdin(
        client, done, batch_queue, barge_in, sent_chats, gate_raise_hand,
        collaborative=bool(collaborative), realtime=realtime is not None))

    async def stop_reading_when_done():  # don't wait for the next event after "leave"
        await done.wait()
        if client.ws:
            await client.ws.close()
    stop_task = asyncio.create_task(stop_reading_when_done())

    # ── Periodic batch timeout (safety net) ──
    # If a multi-sentence batch hasn't completed in 60s — e.g., backend's
    # ttsQueue dropped a sentence silently on overflow — emit tts.error for
    # all pending batches and clear the queue. Prevents permanent deadlock.
    # Stale backend tts.done events arriving after a timed-out batch are
    # cleared then flow through the single-sentence passthrough; this is an
    # accepted minor noise artifact (no functional impact).
    async def _batch_timeout_check():
        while not done.is_set():
            try:
                await asyncio.sleep(5)
            except asyncio.CancelledError:
                return
            if not batch_queue:
                continue
            now = time.time()
            if now - batch_queue[0]["created_at"] > 60:
                count = len(batch_queue)
                emit_err(f"tts batch timeout after 60s — aborting {count} pending batches")
                for _ in range(count):
                    emit({"event": "tts.error", "reason": "tts_timeout"})
                batch_queue.clear()
    batch_timeout_task = asyncio.create_task(_batch_timeout_check())

    # ── Track state ──
    bot_name_lower = bot_name.lower()
    is_speaking = False
    ready = ""  # who told us that the bot is in: "event" (call.bot_ready) or "state" (call.state)
    greeted = False
    participants = set()

    # ── Process events (with reconnection) ──
    while not done.is_set():
        try:
            async for msg in ws:
                if done.is_set():
                    break

                event = json.loads(msg)
                event_type = event.get("event", event.get("type", ""))

                # ── Bot lifecycle ──
                if event_type == "call.bot_joining_meeting":
                    detail = event.get("detail", "")
                    emit({"event": "call.bot_joining_meeting", "call_id": call_id, "detail": detail})
                    emit_err(f"Bot joining meeting ({detail})")

                elif event_type == "call.bot_waiting_room":
                    emit({"event": "call.bot_waiting_room", "call_id": call_id})
                    emit_err("Bot is in the waiting room — waiting to be admitted")

                elif event_type == "call.bot_ready" or (
                        event_type == "call.state" and event.get("status") == "bot_ready" and not ready):
                    # call.state: sent on every connect, so it also tells us when we missed call.bot_ready.
                    told, ready = ready, "event" if event_type == "call.bot_ready" else "state"
                    if told == "state":
                        continue  # both arrived: the agent knows already
                    emit(bot_ready_event(event, call_id))
                    emit_err("Bot joined the meeting" + (f" on behalf of {event['zoom_name']}" if event.get("zoom_name") else ""))

                # ── Zoom: the person the bot joined for left; Zoom removed the bot ──
                elif event_type == "call.zoom_rejoining":
                    emit({"event": "call.zoom_rejoining", "call_id": call_id,
                          "rejoin_until": event.get("rejoin_until", "")})
                    emit_err("Zoom: the person the bot joined for left; the bot is out and rejoins when they are back (up to 5 minutes)")

                elif event_type == "call.zoom_rejoined":
                    emit({"event": "call.zoom_rejoined", "call_id": call_id, "zoom_name": event.get("zoom_name", "")})
                    emit_err("Zoom: the bot is back in the meeting")

                # ── Reservation (only with --reservation-id): claimed = fast start ──
                elif event_type == "call.reservation":
                    emit({"event": "call.reservation", "call_id": call_id,
                          "reservation_id": event.get("reservation_id", ""),
                          "result": event.get("result", "")})
                    emit_err(f"Reservation: {event.get('result', '')}")

                # ── Participant joined ──
                elif event_type == "participant.joined":
                    participant = event.get("participant", {})
                    name = participant.get("name", event.get("name", "Unknown"))
                    participants.add(name)
                    emit({"event": "participant.joined", "name": name})
                    emit_err(f"Participant joined: {name}")

                    # Greet when first non-bot participant joins.
                    # The agent SHOULD greet unless explicitly told not to.
                    if not greeted and not collaborative and realtime is None and name.lower() != bot_name_lower:
                        greeted = True
                        emit({
                            "event": "greeting.prompt",
                            "participant": name,
                            "hint": f"{name} joined. Introduce yourself and greet them via tts.speak. Active participation is the default — do not stay silent.",
                        })

                # ── Participant left ──
                elif event_type == "participant.left":
                    participant = event.get("participant", {})
                    name = participant.get("name", event.get("name", "Unknown"))
                    participants.discard(name)
                    emit({"event": "participant.left", "name": name})

                # ── Transcript final ──
                elif event_type == "transcript.final":
                    speaker_obj = event.get("speaker", {})
                    if isinstance(speaker_obj, dict):
                        speaker = speaker_obj.get("name", "Unknown")
                    else:
                        speaker = str(speaker_obj)
                    text = event.get("text", "").strip()

                    # Realtime: each line is already a whole utterance (the
                    # backend detects them); agent.request carries them to the agent.
                    # Live lines: --output file always, stdout on request.
                    if realtime is not None:
                        if text:
                            line = {"event": "user.message", "speaker": speaker, "text": text}
                            emit_transcript(line, event.get("timestamp"), transcript_events)
                        continue

                    # Drive the barge-in state machine: STT just decided the
                    # utterance ended → start cooldown timer.
                    barge_in.on_final()

                    # FirstCall does not transcribe bot audio — every transcript
                    # event is from a human. We deliberately do NOT filter by
                    # speaker.name == bot_name here: a participant who happens
                    # to share the bot's display name is still a real human and
                    # the agent must hear them.
                    if not text:
                        continue

                    # Feed to VAD state machine — emits user.message after the cooldown
                    vad.on_transcript_final(speaker, text, event.get("timestamp"))

                # ── Transcript partial ──
                elif event_type == "transcript.partial":
                    speaker_obj = event.get("speaker", {})
                    if isinstance(speaker_obj, dict):
                        speaker = speaker_obj.get("name", "Unknown")
                    else:
                        speaker = str(speaker_obj)

                    # Drive the barge-in state machine: STT detected speech
                    # → lock the gate, cancel any pending cooldown.
                    barge_in.on_partial()

                    # Tell VAD buffer the user is still speaking
                    vad.on_transcript_partial(speaker, event.get("text", ""))

                # ── Chat message received ──
                elif event_type == "chat.message":
                    sender = event.get("sender", "Unknown")
                    message = event.get("message", "")
                    if not message:
                        pass  # nothing to emit
                    elif sender.lower() == bot_name_lower and message in sent_chats:
                        # Echo of our own outbound chat — suppress and consume one
                        # entry so a subsequent legit human chat with the same
                        # text passes through correctly.
                        sent_chats.remove(message)
                    else:
                        emit_transcript({"event": "chat.received", "sender": sender, "message": message},
                                        event.get("timestamp"))

                # ── Our chat message was not posted (chat.sent is not forwarded) ──
                elif event_type == "chat.failed":
                    _emit_chat_failed(event, sent_chats)

                elif event_type == "command.error" and event.get("command") == "meeting.send_chat":
                    _emit_backend_reply({**event, "command": "send_chat"})

                # ── Mic result (reply to the mic command) ──
                elif event_type == "meeting.mic.result":
                    _emit_mic_result(event)

                # ── Screenshot result ──
                elif event_type == "screenshot.result":
                    emit({
                        "event": "screenshot.result",
                        "data": event.get("data", ""),
                        "width": event.get("width", 0),
                        "height": event.get("height", 0),
                        "request_id": event.get("request_id", ""),
                    })

                # ── TTS lifecycle ──
                elif event_type == "tts.started":
                    is_speaking = True

                elif event_type == "tts.done":
                    is_speaking = False
                    # Multi-sentence batch aggregation: decrement the head batch's
                    # received count; emit ONE tts.done to agent only when
                    # received == expected. If batch_queue is empty, this is a
                    # single-sentence passthrough (or a stray done after a cleared
                    # batch — accepted noise per design).
                    if batch_queue:
                        entry = batch_queue[0]
                        entry["received"] += 1
                        if entry["received"] >= entry["expected"]:
                            batch_queue.popleft()
                            emit({"event": "tts.done"})
                    else:
                        emit({"event": "tts.done"})

                elif event_type == "tts.error":
                    is_speaking = False
                    emit({"event": "tts.error", "reason": event.get("reason", "unknown")})
                    batch_queue.clear()  # tts.error terminates all pending batches

                elif event_type == "tts.interrupted":
                    is_speaking = False
                    emit({
                        "event": "tts.interrupted",
                        "reason": event.get("reason", "user_speaking"),
                        "sentence_index": event.get("sentence_index", -1),
                        "elapsed_ms": event.get("elapsed_ms", 0),
                    })
                    batch_queue.clear()  # tts.interrupted terminates all pending batches

                # ── Collaborative voice intelligence ──
                # (the barge-in gate and raise-hand only act on tts.speak, so
                # they never run in collaborative.)
                elif event_type in ("command.ack", "command.error") and (
                        event.get("command") in VOICE_COMMANDS
                        or (realtime is not None and event.get("command") in REALTIME_COMMANDS)):
                    _emit_backend_reply(event)

                elif event_type == "voice.text":
                    line = {"event": "voice.text", "text": event.get("text", "")}
                    # Realtime: stdout only on request, it is in agent.request's transcript anyway.
                    emit_transcript(line, event.get("timestamp"), realtime is None or transcript_events)

                elif event_type == "voice.state":
                    # Chatty (every state change) — only with --voice-events.
                    if (collaborative or realtime is not None) and voice_events:
                        emit({"event": "voice.state", "state": event.get("state", "")})

                # ── Realtime: the voice asks the agent ──
                elif event_type == "agent.request" and realtime is not None:
                    emit({
                        "event": "agent.request",
                        "request_id": event.get("request_id", ""),
                        "question": event.get("question", ""),
                        "transcript": event.get("transcript") or [],
                    })

                elif event_type == "agent.leave_request" and realtime is not None:
                    emit({
                        "event": "agent.leave_request",
                        "request_id": event.get("request_id", ""),
                        "reason": event.get("reason", ""),
                        "hint": "The bot said goodbye. Send {\"command\": \"leave\"} if the meeting is done for you.",
                    })

                elif event_type in ("call.degraded", "call.recovered"):
                    out = {"event": event_type, "reason": event.get("reason", "")}
                    if event_type == "call.degraded" and collaborative:
                        out["hint"] = ("Voice intelligence is unavailable. Use send_chat and wait for "
                                       "call.recovered, or leave and rejoin with --voice-strategy direct.")
                    elif event_type == "call.degraded" and realtime is not None:
                        out["hint"] = ("The bot's voice is unavailable; it will not answer on its own. Use "
                                       "send_chat and wait for call.recovered, or leave and rejoin with "
                                       "--voice-strategy direct.")
                    emit(out)

                # ── Warnings ──
                elif event_type == "call.max_duration_warning":
                    emit({
                        "event": "call.max_duration_warning",
                        "minutes_remaining": event.get("minutes_remaining", 5),
                    })
                    emit_err(f"Warning: call will end in {event.get('minutes_remaining', 5)} minutes (max duration)")

                elif event_type == "call.credits_low":
                    emit({
                        "event": "call.credits_low",
                        "balance_microcents": event.get("balance_microcents", 0),
                        "estimated_minutes_remaining": event.get("estimated_minutes_remaining", 0),
                    })
                    emit_err(f"Warning: credits low — estimated {event.get('estimated_minutes_remaining', 0)} minutes remaining")

                # ── Call ended ──
                elif event_type == "call.ended":
                    reason = event.get("reason", "unknown")
                    emit(call_ended_event(event))
                    emit_err(f"Call ended: {reason}" + (f" — {event['message']}" if event.get("message") else ""))
                    done.set()
                    break

            # If we exited the for loop without done being set, WS closed gracefully
            if not done.is_set():
                raise websockets.exceptions.ConnectionClosed(None, None)

        except websockets.exceptions.ConnectionClosed:
            if done.is_set():
                break
            emit_err("WebSocket disconnected, checking call status...")
            if await client.reconnect_ws(call_id, done):
                ws = client.ws
                emit_err("Resuming event stream")
                continue
            elif done.is_set():  # the agent left meanwhile
                break
            else:
                emit({"event": "call.ended", "reason": "connection_lost"})
                emit_err("WebSocket reconnection failed — call ended")
                break
        except Exception as e:
            emit({"event": "error", "message": str(e)})
            emit_err(f"Error: {e}")
            break

    # ── Cleanup ──
    await vad.flush()
    if client.left:
        await client.make_sure_call_ended(call_id)
    stop_task.cancel()
    stdin_task.cancel()
    batch_timeout_task.cancel()
    await client.close()


# ──────────────────────────────────────────────────────────────────────────────
# MAIN
# ──────────────────────────────────────────────────────────────────────────────

INTERRUPTION_WINDOW_MS = 500


def zoom_options(join: str, connections: str):
    """The call's "zoom" block from --zoom-join / --zoom-connections (None = backend default:
    auto with the account's default connection). Zoom links only; the backend ignores it elsewhere."""
    ids = [c.strip() for c in connections.split(",") if c.strip()]
    if join == "auto" and not ids:
        return None
    zoom = {"join_method": join}
    if ids:
        zoom["connection_ids"] = ids
    return zoom


def bot_ready_event(event: dict, call_id: str) -> dict:
    """call.bot_ready for the agent; on Zoom also how it joined and for whom."""
    out = {"event": "call.bot_ready", "call_id": call_id}
    for k in ("zoom_join_method", "zoom_name"):
        if event.get(k):
            out[k] = event[k]
    return out


def call_ended_event(event: dict) -> dict:
    """call.ended for the agent; error_code + message say why when the meeting provider ended it."""
    out = {"event": "call.ended", "reason": event.get("reason", "unknown")}
    for k in ("error_code", "message"):
        if event.get(k):
            out[k] = event[k]
    return out


def default_strategy(voice: str) -> str:
    """No --voice-strategy given: realtime, unless --voice names a direct (TTS) voice."""
    return "direct" if voice and voice not in REALTIME_VOICES else "realtime"


def loud_frames(pct):
    """Loud 20 ms frames needed within the 500 ms window for --interruption-loudness pct."""
    window = INTERRUPTION_WINDOW_MS // 20
    return max(1, -(-window * pct // 100))


def main():
    _fix_stdio_encoding()
    parser = argparse.ArgumentParser(
        description="AgentCall Voice Bridge — connects an AI coding agent to a meeting",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
This script is spawned by an AI agent framework (Claude Code, Cursor, etc.)
as a subprocess. It bridges meeting audio I/O with the agent via stdin/stdout.

The agent framework's existing session context is used — no separate LLM needed.
Transcripts arrive as instructions; tts.speak sends voice responses.

Protocol:
  stdout: {"event": "user.message", "speaker": "Alice", "text": "..."} (meeting → agent)
  stdin:  {"command": "tts.speak", "text": "...", "voice": "af_heart"}  (agent → meeting)
        """,
    )
    parser.add_argument("meet_url", help="Meeting URL (Google Meet, Zoom, or Teams)")
    parser.add_argument("--name", default="Agent", help="Bot name in participant list (default: Agent)")
    parser.add_argument("--voice", default="",
        help="Voice. Direct: TTS voice ID (default: af_heart). Collaborative: "
             "voice.heart (default), voice.bella, voice.echo, voice.eric. Realtime: a realtime "
             "female.breezy (default), female.firm, female.bright, male.upbeat, male.firm, male.calm.")
    parser.add_argument("--voice-strategy", default=None, choices=["direct", "collaborative", "realtime"],
        help="realtime (default): a realtime voice answers on its own and asks the agent (agent.request) "
             "when needed. direct: the agent speaks with tts.speak (use it for listen-only / note-taking "
             "calls). collaborative: voice intelligence speaks; the agent uses inject.* / trigger.speak / "
             "voice.context_update. Without this option a direct TTS --voice (e.g. af_heart) keeps direct.")
    parser.add_argument("--trigger-words", default="",
        help="Collaborative / realtime: comma-separated names the bot answers to besides --name (e.g. \"juno,zuno\").")
    parser.add_argument("--context", default="",
        help="Collaborative / realtime: initial context for voice intelligence (collaborative: max 4000 characters; realtime: max 10,000).")
    parser.add_argument("--audience", default="auto", choices=["auto", "one-on-one", "team"],
        help="Realtime: one-on-one answers everything said, team answers only when addressed; "
             "auto (default) picks by the number of people in the call.")
    parser.add_argument("--search", default="on", choices=["on", "off"],
        help="Realtime: let the voice look up current facts on the web (default: on).")
    parser.add_argument("--languages", default="",
        help="Realtime: comma-separated languages the bot may speak, the first is its default "
             "(e.g. \"Malayalam,English\"; at most 5). It then never speaks any other language, "
             "even when spoken to in one. Default: any language.")
    parser.add_argument("--interruption-loudness", type=int, default=None, metavar="PCT",
        help="Realtime: how much (0-100 %%) of the first half-second of a sound must be loud before it "
             "counts as speech and stops the bot (default 55). Lower = stops on shorter sounds; higher = "
             "ignores more noise (coughs, clicks, \"mm\"), but short words can be missed. Recommended 30-60.")
    parser.add_argument("--transcript-events", action="store_true",
        help="Realtime: also print every transcript line (user.message, voice.text) to stdout as it "
             "arrives. Off by default: agent.request carries the lines since the previous request.")
    parser.add_argument("--barge-in-prevention", default="on", choices=["on", "off"],
        help="Collaborative: on (default) waits for people to stop talking before speaking; "
             "off replies sooner but may talk over people.")
    parser.add_argument("--voice-events", action="store_true",
        help="Collaborative / realtime: also forward voice.state events (every state change; off by default).")
    parser.add_argument(
        "--vad-timeout", type=float, default=1.25,
        help="Cooldown seconds after the most recent transcript.final before emitting "
             "the buffered utterance. A new partial cancels the cooldown (user resumed). "
             "Raise for slow speakers, lower for fast back-and-forth. (default: 1.25)"
    )
    parser.add_argument("--output", default="",
        help="Also write events to this file (for file-based polling). "
             "Events go to both stdout AND this file."
    )
    parser.add_argument("--max-duration", type=int, default=0,
        help="Max call duration in minutes (default: plan limit). Cannot exceed plan limit."
    )
    parser.add_argument("--alone-timeout", type=int, default=0,
        help="Leave if alone for N seconds (default: 120). Set 0 for plan default."
    )
    parser.add_argument("--silence-timeout", type=int, default=0,
        help="Leave if silent for N seconds (default: 300). Set 0 for plan default."
    )
    parser.add_argument("--reservation-id", default="",
        help="Start on a reserved bot (res_..., booked with reserve.py; Pro/Enterprise) for a "
             "fast join. Mode must match the reservation (audio). The bot always starts; "
             "a call.reservation event says if the reserved bot was used (claimed).")
    parser.add_argument("--zoom-join", default="auto", choices=["auto", "obf", "browser"],
        help="Zoom only: auto (default) joins on behalf of a connected Zoom user who is in the meeting "
             "(see zoom.py), else falls back to a browser join; browser = the user won't attend (skips "
             "waiting for them); obf = only on behalf of a connected user.")
    parser.add_argument("--zoom-connections", default="",
        help="Zoom only: comma-separated connection ids (zoom.py list) of up to 3 connected people who "
             "will attend. Default: your default connection.")
    args = parser.parse_args()
    if args.voice_strategy is None:
        args.voice_strategy = default_strategy(args.voice)
        if args.voice_strategy == "direct":
            emit_err(f"--voice {args.voice} is a direct voice: using --voice-strategy direct")
    zoom = zoom_options(args.zoom_join, args.zoom_connections)

    collaborative = None
    realtime = None
    if args.languages and args.voice_strategy != "realtime":
        parser.error("--languages needs --voice-strategy realtime")
    if args.interruption_loudness is not None:
        if args.voice_strategy != "realtime":
            parser.error("--interruption-loudness needs --voice-strategy realtime")
        if not 0 <= args.interruption_loudness <= 100:
            parser.error("--interruption-loudness must be 0-100")
    if args.voice_strategy == "realtime":
        voice = args.voice or REALTIME_DEFAULT_VOICE
        if voice not in REALTIME_VOICES:
            parser.error(f"--voice {voice} is not a realtime voice; use one of: {', '.join(REALTIME_VOICES)}")
        realtime = {
            "voice": voice,
            "trigger_words": [w.strip() for w in args.trigger_words.split(",") if w.strip()],
            "audience": args.audience,
            "search": args.search == "on",
        }
        if args.context:
            realtime["context"] = args.context
        langs = [l.strip() for l in args.languages.split(",") if l.strip()]
        if langs:
            realtime["languages"] = langs
        # Interruption: a new sound counts as speech when this share of its first 500 ms
        # (25 frames of 20 ms) is loud; at least 1 frame (0 would mean the backend default).
        realtime["vad_confirm_ms"] = INTERRUPTION_WINDOW_MS
        realtime["vad_min_loud_frames"] = loud_frames(55 if args.interruption_loudness is None else args.interruption_loudness)
    elif args.voice_strategy == "collaborative":
        voice = args.voice or "voice.heart"
        if voice not in COLLABORATIVE_VOICES:
            parser.error(f"--voice {voice} is not a collaborative voice; use one of: {', '.join(COLLABORATIVE_VOICES)}")
        collaborative = {
            "trigger_words": [w.strip() for w in args.trigger_words.split(",") if w.strip()],
            "barge_in_prevention": args.barge_in_prevention == "on",
            "voice": voice,
        }
        if args.context:
            collaborative["context"] = args.context
    else:
        voice = args.voice or "af_heart"

    global _output_file
    if args.output:
        _output_file = args.output
        emit_err(f"Events also writing to: {_output_file}")

    asyncio.run(run_bridge(
        args.meet_url, args.name, voice, args.vad_timeout,
        max_duration=args.max_duration * 60000 if args.max_duration > 0 else 0,
        alone_timeout=args.alone_timeout * 1000 if args.alone_timeout > 0 else 0,
        silence_timeout=args.silence_timeout * 1000 if args.silence_timeout > 0 else 0,
        collaborative=collaborative,
        voice_events=args.voice_events,
        realtime=realtime,
        transcript_events=args.transcript_events,
        reservation_id=args.reservation_id,
        zoom=zoom,
    ))


if __name__ == "__main__":
    main()
