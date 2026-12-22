#!/usr/bin/env python3
"""
AgentCall — Visual Voice Bridge with Screenshare

Like bridge.py but with visual presence + screenshare capability.
The bot joins with an animated avatar (voice states visible to participants)
and can screenshare any URL into the meeting.

Uses webpage-av-screenshare mode. By default starts a local avatar template
server and tunnels it to the cloud — no manual setup needed.

Everything from bridge.py is included:
  - VAD coalescing (state machine), chat I/O, raise hand, screenshots, graceful exit

Additional features:
  - Bot has a visual avatar (7 voice states: listening, speaking, etc.)
  - Agent can screenshare public URLs or local ports into the meeting
  - Screenshare can be started/stopped dynamically during the call
  - Tunnel client runs automatically for local UI and screenshare

PROTOCOL (extends bridge.py):

  Additional stdout events:
    {"event": "call.reservation", "reservation_id": "res_...", "result": "claimed"}  (--reservation-id)
    {"event": "screenshare.started", "url": "https://..."}
    {"event": "screenshare.stopped"}
    {"event": "screenshare.error", "message": "Failed to load URL"}

  Additional stdin commands:
    {"command": "screenshare.start", "url": "https://slides.google.com/..."}
    {"command": "screenshare.start", "port": 3001}
    {"command": "screenshare.swap", "port": 3002}             — atomic stop+start
    {"command": "screenshare.swap", "url": "https://..."}    — atomic stop+start
    {"command": "screenshare.stop"}

  Collaborative voice strategy (--voice-strategy collaborative): voice
  intelligence speaks for the bot. Speak with inject.verbatim / inject.natural
  (tts.speak is rejected), steer with trigger.speak / voice.contribute /
  voice.context_update. Each gets the backend's command.ack or command.error.
  Extra stdout events: voice.text, call.degraded, call.recovered, and
  voice.state with --voice-events.

  Realtime voice strategy (--voice-strategy realtime): a realtime voice model
  in the cloud is the bot's voice and drives the avatar's states; it asks you
  only when it needs you: {"event": "agent.request", "request_id", "question",
  "transcript": [lines since the previous request]}. Answer with inject.natural
  + request_id (several per request: "final": false for status updates;
  "silent": true for facts the bot keeps until asked). Also: agent.leave_request.
  Realtime voice commands: only inject.natural, voice.context_update, tasks.set
  (also shown on the avatar); tts.speak, inject.verbatim, trigger.speak and
  voice.contribute are refused with command.error. Live transcript
  lines go to the --output file, and to stdout with --transcript-events.

Usage:
    export AGENTCALL_API_KEY="ak_ac_your_key"

    # With built-in avatar template (starts local server + tunnel automatically)
    python bridge-visual.py "https://meet.google.com/abc" --name "Claude"

    # With public webpage as bot's video feed (no tunnel needed)
    python bridge-visual.py "https://meet.google.com/abc" --webpage-url "https://your-site.com/avatar"

    # With custom local UI on port 3000 (tunnel auto-started)
    python bridge-visual.py "https://meet.google.com/abc" --ui-port 3000

Dependencies:
    pip install aiohttp websockets
"""

import argparse
import asyncio
import base64
import contextlib
import json
import os
import socket
import sys
import threading
import time
from collections import deque
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional
from urllib.parse import urljoin, urlsplit, urlunsplit

import aiohttp
import websockets
from websockets.protocol import State as _WSState


def _ws_is_open(ws) -> bool:
    """True while a websockets connection is open. websockets >= 14 returns a
    ClientConnection, which has no `.closed`; `.state` works on 12 through 17."""
    return ws is not None and getattr(ws, "state", None) is _WSState.OPEN


# ──────────────────────────────────────────────────────────────────────────────
# SCREENSHARE HELPERS
#
# These exist because FirstCall's headless browser caches the screenshare URL
# aggressively — a swap from one local port to another keeps showing the OLD
# content because the URL (https://tunnel/screenshare/) doesn't change.
#
# Cache-buster: append ?_acv=<ms> so every start is a fresh URL.
# Pre-flight: TCP-probe the local port before sending start, so a dead port
#             produces a clear screenshare.error instead of a silent white page.
# State tracking: lets screenshare.swap wait for FirstCall to confirm the
#                 previous screenshare has stopped before issuing the new start
#                 (eliminates race where start arrives before stop is processed).
# ──────────────────────────────────────────────────────────────────────────────

def _is_port_reachable(host: str, port: int, timeout: float = 0.5) -> bool:
    """Quick TCP probe — is something listening on host:port?"""
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True
    except (OSError, socket.timeout):
        return False


def _cache_busted_url(base: str) -> str:
    """Append a millisecond timestamp as ?_acv= so FirstCall's browser reloads.
    Handles hash fragments correctly: per RFC 3986, query must precede fragment.
    Only used for the local tunnel URL — never for external URLs (would break
    signed URLs like S3/CloudFront/Vimeo where the signature includes the query)."""
    fragment = ""
    if "#" in base:
        base, frag = base.split("#", 1)
        fragment = "#" + frag
    sep = "&" if "?" in base else "?"
    return f"{base}{sep}_acv={int(time.time() * 1000)}{fragment}"


class ScreenshareState:
    """Tracks screenshare lifecycle so screenshare.swap can wait for stop confirmation, and
    what is being shared so it can be shared again after a network drop."""

    def __init__(self, port: int = 0):
        self.active = False
        self.port = port         # local port being shared through the tunnel (0 = a public URL / nothing)
        self.starts = 0          # shares issued by this bridge (tells a newer share from the dropped one)
        self.resharing = False   # sharing again after a drop: its "stopped" is not news for the agent
        self.bot_away = False    # Zoom removed the bot for now (call.zoom_rejoining … call.zoom_rejoined)
        self.lock = asyncio.Lock()  # one start / stop / swap / re-share at a time
        self._stopped_event = asyncio.Event()
        self._stopped_event.set()  # initially stopped → wait_stopped() returns immediately

    def mark_starting(self, port: int = 0):
        """Bridge issued screenshare.start — active until FirstCall confirms stop."""
        self.port = port
        self.starts += 1
        self.mark_started()

    def mark_started(self):
        """FirstCall confirmed screenshare.started (also a share set up at call creation)."""
        self.active = True
        self._stopped_event.clear()

    def mark_stopped(self):
        """FirstCall confirmed screenshare.stopped (or error) — wake any swap waiters."""
        self.active = False
        self._stopped_event.set()

    async def wait_stopped(self, timeout: float = 5.0) -> bool:
        """Block until FirstCall confirms stop, or timeout. Returns True if confirmed."""
        try:
            await asyncio.wait_for(self._stopped_event.wait(), timeout=timeout)
            return True
        except asyncio.TimeoutError:
            return False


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


# ── Stdin command-name resolution + observability (mirrors bridge.py) ──
# Bridges accept both the `command` shorthand and the raw API `type` form; for
# meeting actions the raw API name differs from the shorthand and is mapped
# here. command.ack is emitted for each accepted command (before it is
# forwarded) and command.error for an unknown command, so an operator can tell
# "the bridge received the line" from a shell/pipe delivery drop.
_STDIN_TYPE_ALIASES = {
    "meeting.send_chat": "send_chat",
    "meeting.raise_hand": "raise_hand",
    "meeting.mic": "mic",
    "meeting.leave": "leave",
    "screenshot.take": "screenshot",
}


def _stdin_command_name(cmd: dict) -> str:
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
REALTIME_VOICES = ("female.breezy", "female.firm", "female.bright", "male.upbeat", "male.firm", "male.calm")
REALTIME_DEFAULT_VOICE = "female.breezy"
# Realtime voice strategy: only these voice commands are forwarded; the bot talks by itself.
REALTIME_COMMANDS = ("inject.natural", "voice.context_update", "tasks.set")
# Refused in realtime by the bridge (they don't fit a bot that talks by itself).
REALTIME_REFUSED = ("tts.speak", "inject.verbatim", "trigger.speak", "voice.contribute")
REALTIME_REFUSED_MSG = ("Not available in realtime. Use inject.natural: with request_id to answer an "
                        "agent.request, without it to say something now.")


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
# AUTO-THINKING — broadcasts voice.state=thinking on every user.message so the
# avatar shows visible feedback during the gap between "user finished" and
# "bot starts answering." Without this, the avatar sits at "listening" the
# whole time the agent is processing and the user thinks the bot is dead.
#
# Three triggers clear the thinking state:
#   - tts.speak from agent → cancel timer silently. The backend's auto
#     voice.state=speaking on tts.speak start will overwrite the visual.
#   - set_state from agent → cancel timer silently. The agent took explicit
#     control; their state is already going through.
#   - any other agent command (send_chat / screenshare.* / webpage.* /
#     mic / raise_hand / leave) → cancel timer + broadcast voice.state=
#     listening. The command has no own visual, so we explicitly clear.
#   - 10s timeout → broadcast voice.state=listening. Catches the silent-
#     observer / notetaker case and stuck-agent recovery.
#
# screenshot is intentionally NOT a clear trigger — it's a data-gathering
# input, often part of the agent's thinking process.
# ──────────────────────────────────────────────────────────────────────────────

class AutoThinking:
    """Auto-broadcasts voice.state=thinking on user.message; clears on next
    agent activity or after a fallback timeout."""

    TIMEOUT_SECONDS = 10.0

    def __init__(self, client: "APIClient"):
        self._client = client
        self._task: Optional[asyncio.Task] = None
        self._active = False  # True iff thinking has been set and not yet cleared

    async def trigger(self):
        """Broadcast thinking + (re)start the 10s clear timer."""
        self._cancel_task()
        self._active = True
        await self._client.send({"type": "voice.state_update", "state": "thinking"})
        self._task = asyncio.create_task(self._clear_after_timeout())

    async def _clear_after_timeout(self):
        try:
            await asyncio.sleep(self.TIMEOUT_SECONDS)
        except asyncio.CancelledError:
            return
        self._task = None
        if self._active:
            self._active = False
            await self._client.send({"type": "voice.state_update", "state": "listening"})

    def cancel_silent(self):
        """Caller will set its own visual (tts.speak via backend, or set_state)."""
        self._cancel_task()
        self._active = False

    async def cancel_and_clear(self):
        """Caller has no own visual; broadcast listening if we set thinking."""
        was_active = self._active
        self._cancel_task()
        self._active = False
        if was_active:
            await self._client.send({"type": "voice.state_update", "state": "listening"})

    def _cancel_task(self):
        if self._task and not self._task.done():
            self._task.cancel()
        self._task = None


# ──────────────────────────────────────────────────────────────────────────────
# GATE RAISE-HAND — see bridge.py source for the full block-comment design
# rationale. If a gated tts.speak waits >10s for the human to stop talking,
# politely raise the bot's hand. In bridge-visual mode (with_avatar_state=
# True), also flip the avatar to "waiting_to_speak". Last-write-wins:
# subsequent agent set_state or backend auto-state overrides the avatar
# state; the raised hand stays raised (no lower_hand command exists).
#
# The lock around forward_tts_with_gate naturally limits this to one
# raise per locked window — only the tts.speak holding the lock awaits
# the gate; queued tts.speaks find the gate IDLE when their turn comes.
# ──────────────────────────────────────────────────────────────────────────────

class GateRaiseHand:
    """Raises the bot's hand (and optionally flips avatar to waiting_to_speak)
    if the barge-in gate stays locked >DELAY_SECONDS."""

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
                          webpage_url: str = "", screenshare_url: str = "",
                          ui_port: int = 0, screenshare_port: int = 0,
                          max_duration: int = 0, alone_timeout: int = 0,
                          silence_timeout: int = 0, collaborative: dict = None,
                          realtime: dict = None, reservation_id: str = "",
                          zoom: dict = None) -> dict:
        params = {
            "meet_url": meet_url,
            "bot_name": bot_name,
            "mode": "webpage-av-screenshare",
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
        if webpage_url:
            params["webpage_url"] = webpage_url
        if screenshare_url:
            params["screenshare_url"] = screenshare_url
        if max_duration > 0:
            params["max_duration"] = max_duration
        if alone_timeout > 0:
            params["alone_timeout"] = alone_timeout
        if silence_timeout > 0:
            params["silence_timeout"] = silence_timeout
        if ui_port:
            params["ui_port"] = ui_port
        if screenshare_port:
            params["screenshare_port"] = screenshare_port
        if reservation_id:
            params["reservation_id"] = reservation_id
        if zoom:
            params["zoom"] = zoom

        session = await self._get_session()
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
# TEMPLATE SERVER
#
# Starts a local HTTP server to serve built-in UI templates.
# The template page is injected with query params (ws, name) so it can
# connect back to AgentCall's WebSocket for voice state + audio events.
# ──────────────────────────────────────────────────────────────────────────────

class TemplateServer:
    """Local HTTP server that serves a UI template with dynamic WS config.
    Also exposes /tasks.json — the in-memory list of work-in-progress tasks
    set by the agent via tasks.set, polled by the avatar template every 2s."""

    def __init__(self, template_dir: str, shared_js_path: str):
        self.template_dir = template_dir
        self.shared_js_path = shared_js_path
        self.ws_url = ""
        self.bot_name = "Agent"
        # Agent's current task list (max 3 strings, 30 chars each — validated
        # in read_stdin's tasks.set handler before write). Polled by templates
        # via GET /tasks.json (relative path, served through the tunnel as
        # /ui/tasks.json from the cloud's perspective).
        self.current_tasks: list[str] = []

    def set_ws_url(self, url: str):
        self.ws_url = url

    def set_bot_name(self, name: str):
        self.bot_name = name

    async def handle_index(self, request):
        """Serve index.html. The backend appends ?ws= and &name= to the URL
        that FirstCall loads, so the template reads them from window.location.search."""
        from aiohttp import web
        index_path = os.path.join(self.template_dir, "index.html")
        if not os.path.exists(index_path):
            return web.Response(status=404, text="Template not found")
        with open(index_path, "r", encoding="utf-8") as f:
            html = f.read()
        return web.Response(text=html, content_type="text/html")

    async def handle_shared_js(self, request):
        """Serve the shared agentcall-audio.js file."""
        from aiohttp import web
        if os.path.exists(self.shared_js_path):
            with open(self.shared_js_path, "r", encoding="utf-8") as f:
                return web.Response(text=f.read(), content_type="application/javascript")
        return web.Response(status=404)

    async def handle_tasks(self, request):
        """Serve the agent's current task list as JSON."""
        from aiohttp import web
        return web.json_response({"tasks": self.current_tasks})

    async def handle_static(self, request):
        """Serve other static files from the template directory."""
        from aiohttp import web
        filename = request.match_info.get("filename", "")
        filepath = os.path.realpath(os.path.join(self.template_dir, filename))
        # Prevent path traversal — file must be inside template directory
        if not filepath.startswith(os.path.realpath(self.template_dir) + os.sep):
            return web.Response(status=403, text="Forbidden")
        if os.path.exists(filepath) and os.path.isfile(filepath):
            return web.FileResponse(filepath)
        return web.Response(status=404)


async def start_template_server(template_name: str):
    """Start a local HTTP server for a built-in template. Returns (server, port)."""
    from aiohttp import web

    # Find templates relative to this script: ../../ui-templates/
    script_dir = os.path.dirname(os.path.abspath(__file__))
    templates_base = os.path.join(script_dir, "..", "..", "ui-templates")
    template_dir = os.path.join(templates_base, template_name)
    shared_js = os.path.join(templates_base, "agentcall-audio.js")

    if not os.path.isdir(template_dir):
        emit_err(f"Template '{template_name}' not found at {template_dir}")
        return None, 0

    server = TemplateServer(template_dir, shared_js)
    app = web.Application()
    app.router.add_get("/", server.handle_index)
    # Serve agentcall-audio.js at the path the templates expect (../agentcall-audio.js)
    app.router.add_get("/../agentcall-audio.js", server.handle_shared_js)
    app.router.add_get("/agentcall-audio.js", server.handle_shared_js)
    # Tasks endpoint — polled by the avatar template every 2s for live work-
    # in-progress display. Registered BEFORE the catch-all /{filename} route.
    app.router.add_get("/tasks.json", server.handle_tasks)
    app.router.add_get("/{filename:.+}", server.handle_static)

    runner = web.AppRunner(app, access_log=None)
    await runner.setup()
    # Use port 0 to get a random available port.
    site = web.TCPSite(runner, "127.0.0.1", 0)
    await site.start()
    port = site._server.sockets[0].getsockname()[1]

    return server, port


# ──────────────────────────────────────────────────────────────────────────────
# TUNNEL CLIENT
#
# Connects to AgentCall's tunnel server via WebSocket and proxies HTTP requests
# from FirstCall's browser back to the local template/UI server.
# ──────────────────────────────────────────────────────────────────────────────

# Request headers never forwarded to the local server: connection-scoped, or
# describing the body as it was before the tunnel re-encoded it.
_TUNNEL_SKIP_REQUEST_HEADERS = {"host", "content-length", "connection", "keep-alive", "transfer-encoding",
                                "te", "trailer", "upgrade", "proxy-authorization", "proxy-authenticate"}


def _strip_prefix(path: str, prefix: str) -> Optional[str]:
    """Path inside the local server for /ui, /ui/... or /ui?...; None if it only looks similar (/ui@x, /ui5)."""
    if path == prefix or path[len(prefix):len(prefix) + 1] in ("/", "?") and path.startswith(prefix):
        rest = path[len(prefix):]
        return rest if rest.startswith("/") else "/" + rest
    return None


# AgentCall gives up on a page request after 30 s too.
_LOCAL_TIMEOUT = aiohttp.ClientTimeout(total=30)


def _next_on_same_server(resp, url) -> Optional[str]:
    """Where a redirect leads, if it stays on the same local server; None = let the browser handle it."""
    location = resp.headers.get("Location", "")
    if resp.status not in (301, 302, 303, 307, 308) or not location:
        return None
    here, to = urlsplit(url), urlsplit(urljoin(url, location))
    if to.scheme != here.scheme or to.port != here.port or to.hostname not in ("localhost", "127.0.0.1", "::1"):
        return None
    return urlunsplit((here.scheme, here.netloc, to.path or "/", to.query, ""))


async def _fetch_local(session, method: str, url: str, headers: dict, body):
    """Response of the local server. Redirects are followed on that server only."""
    for _ in range(5):
        resp = await session.request(method, url, headers=headers, data=body if body else None, allow_redirects=False)
        target = _next_on_same_server(resp, url)
        if not target:
            return resp
        resp.release()
        url = target
        if method != "HEAD" and resp.status in (301, 302, 303):  # like a browser after a form
            method, body = "GET", None
    raise ValueError("too many redirects")


class BridgeTunnelClient:
    """Inline tunnel client for bridge-visual — proxies HTTP via WS."""

    def __init__(self, tunnel_ws_url: str, tunnel_id: str, access_key: str,
                 ui_port: int, screenshare_port: int = 0):
        self.tunnel_ws_url = tunnel_ws_url
        self.tunnel_id = tunnel_id
        self.access_key = access_key
        self.ui_port = ui_port
        self.screenshare_port = screenshare_port
        self.webpage_port = 0
        self.on_reconnect = None  # async callback: the tunnel is back after a drop
        self._ws = None
        self._running = False
        self._attempt = 0  # reconnect attempts since the tunnel was last stable

    async def connect(self):
        """Connect to tunnel server and register. After a drop it reconnects by itself until close()."""
        self._running = True
        await self._open()

    async def _open(self):
        ws = await websockets.connect(self.tunnel_ws_url)
        self._ws = ws
        # Send registration with tunnel_access_key (NOT the API key).
        await self._ws.send(json.dumps({
            "type": "tunnel.register",
            "payload": {
                "tunnel_id": self.tunnel_id,
                "tunnel_access_key": self.access_key,
                # Bodies travel as base64 both ways (binary-safe).
                "capabilities": ["binary_bodies"],
            },
        }))
        emit_err(f"Tunnel client connected (tunnel_id={self.tunnel_id[:8]}...)")
        asyncio.create_task(self._read_loop(ws))
        asyncio.create_task(self._heartbeat(ws))

    async def _reconnect(self):
        while self._running:
            delay = _retry_delay(self._attempt)
            log = _log_retry(self._attempt)
            self._attempt += 1
            if log:
                emit_err(f"Tunnel reconnecting in {delay}s (attempt {self._attempt})...")
            await asyncio.sleep(delay)
            if not self._running:
                return
            try:
                await self._open()
            except Exception as e:
                if log:
                    emit_err(f"Tunnel reconnect failed: {e}")
                continue
            asyncio.create_task(self._announce(self._ws))
            return

    async def _announce(self, ws):
        """The server only answers a registration it refuses (and closes): still open = accepted."""
        await asyncio.sleep(1)
        if self._running and ws is self._ws and _ws_is_open(ws) and self.on_reconnect:
            await self.on_reconnect()

    def _resolve_local_url(self, path: str) -> str:
        """Route to correct local port based on path prefix."""
        shared = _strip_prefix(path, "/screenshare")
        if shared and self.screenshare_port:
            return f"http://localhost:{self.screenshare_port}{shared}"
        opened = _strip_prefix(path, "/webpage")
        if opened and self.webpage_port:
            return f"http://localhost:{self.webpage_port}{opened}"
        if not self.ui_port:
            return ""  # a public page: only what the agent shares comes from here
        return f"http://localhost:{self.ui_port}{_strip_prefix(path, '/ui') or '/' + path.lstrip('/')}"

    async def _read_loop(self, ws):
        try:
            async for message in ws:
                msg = json.loads(message)
                msg_type = msg.get("type", "")
                if msg_type == "http.request":
                    asyncio.create_task(self._handle_http(msg))
                elif msg_type == "tunnel.error":
                    error_msg = msg.get("message", "unknown tunnel error")
                    emit_err(f"TUNNEL ERROR: {error_msg}")
                    if self._attempt == 0:  # not on every retry
                        emit({"event": "error", "message": f"Tunnel: {error_msg}"})
        except websockets.ConnectionClosed:
            pass
        if self._running:
            if self._attempt == 0:
                emit_err("Tunnel connection lost")
            await self._reconnect()

    async def _handle_http(self, msg: dict):
        payload = msg.get("payload", msg)
        request_id = payload.get("request_id", msg.get("request_id", ""))
        method = payload.get("method", "GET")
        path = payload.get("path", "/")
        headers = {k: v for k, v in (payload.get("headers") or {}).items()
                   if k.lower() not in _TUNNEL_SKIP_REQUEST_HEADERS}
        # The tunnel always sends request bodies as base64. body_encoding="base64"
        # marks a server that also accepts base64 responses (binary-safe); an
        # older server gets the legacy text format.
        binary = payload.get("body_encoding") == "base64"
        raw_body = payload.get("body", "") or ""
        body = base64.b64decode(raw_body) if binary else raw_body.encode()

        local_url = self._resolve_local_url(path)

        try:
            # Binary mode: auto_decompress=False passes the local server's bytes
            # through untouched, so Content-Encoding stays true for the browser.
            if not local_url:
                raise ValueError("no page is served here")
            async with aiohttp.ClientSession(auto_decompress=not binary, timeout=_LOCAL_TIMEOUT) as session:
                async with await _fetch_local(session, method, local_url, headers, body) as resp:
                    resp_headers = {k: v for k, v in resp.headers.items()}
                    out = {"request_id": request_id, "status": resp.status, "headers": resp_headers}
                    if binary:
                        out["body"] = base64.b64encode(await resp.read()).decode()
                        out["body_encoding"] = "base64"
                    else:
                        out["body"] = await resp.text()
                    response = {
                        "type": "http.response",
                        "request_id": request_id,
                        "payload": out,
                    }
                    await self._ws.send(json.dumps(response))
        except Exception as e:
            response = {
                "type": "http.response",
                "request_id": request_id,
                "payload": {
                    "request_id": request_id,
                    "status": 502,
                    "headers": {"Content-Type": "text/plain"},
                    "body": f"Local server error: {e}",
                },
            }
            await self._ws.send(json.dumps(response))

    async def _heartbeat(self, ws):
        while self._running and _ws_is_open(ws):
            try:
                await asyncio.sleep(30)
                if _ws_is_open(ws):
                    self._attempt = 0  # stable again: the next drop starts with short waits
                    await ws.ping()
            except Exception:
                break

    async def close(self):
        self._running = False
        if self._ws:
            await self._ws.close()


# ──────────────────────────────────────────────────────────────────────────────
# SCREENSHARE COMMANDS
# ──────────────────────────────────────────────────────────────────────────────

async def _screenshare_command(command: str, cmd: dict, client: "APIClient", tunnel_client,
                               tunnel_base_url: str, screenshare_state: Optional[ScreenshareState]):
    """screenshare.start / stop / swap from the agent (caller holds screenshare_state.lock)."""
    if command == "screenshare.start":
        # Start screensharing. Accepts either:
        #   {"command": "screenshare.start", "url": "https://..."}  — public URL
        #   {"command": "screenshare.start", "port": 3001}          — local port via tunnel
        url = cmd.get("url", "")
        port = cmd.get("port", 0)
        if port and tunnel_client and tunnel_base_url:
            # Pre-flight: confirm something is actually listening locally.
            # Catches the "white screen" failure mode where the agent forgot
            # to start its HTTP server, or killed it before sending start.
            if not _is_port_reachable("localhost", port):
                emit({"event": "screenshare.error",
                      "message": f"localhost:{port} is not reachable. Is your local server running?"})
                return
            tunnel_client.screenshare_port = port
            url = _cache_busted_url(tunnel_base_url + "/screenshare/")
            emit_err(f"Screenshare tunneling localhost:{port}")
        # External URLs are passed through as-is. Cache-busting is applied
        # only to the local tunnel URL because that URL is byte-identical
        # across swaps (FirstCall's browser would otherwise see "same URL —
        # don't reload" and keep showing the old content). Two different
        # external URLs in a swap are already different, so the browser
        # reloads naturally. Appending ?_acv would also break signed URLs
        # (S3 pre-signed, Vimeo private, Power BI secure embed, etc.).
        if url:
            if screenshare_state:
                screenshare_state.mark_starting(port if tunnel_client and tunnel_base_url else 0)
            await client.send({
                "type": "screenshare.start",
                "url": url,
            })
        else:
            emit({"event": "screenshare.error", "message": "screenshare.start requires 'url' or 'port'"})

    elif command == "screenshare.stop":
        # Stop screensharing. NOTE: we intentionally do NOT clear
        # tunnel_client.screenshare_port here — FirstCall's browser may have
        # in-flight /screenshare/* fetches, and clearing the port would route
        # them to ui_port (the avatar template), producing garbage on screen.
        # Cleared in the screenshare.stopped event handler instead.
        await client.send({
            "type": "screenshare.stop",
        })

    elif command == "screenshare.swap":
        # Atomic swap: stop the current screenshare, wait for FirstCall to
        # confirm stop, then start the new one with a cache-busted URL.
        # Eliminates race conditions and cache reuse from naive stop+start.
        new_url = cmd.get("url", "")
        new_port = cmd.get("port", 0)
        if not new_url and not new_port:
            emit({"event": "screenshare.error",
                  "message": "screenshare.swap requires 'url' or 'port'"})
            return
        # Pre-flight check on new local port
        if new_port and tunnel_client and tunnel_base_url:
            if not _is_port_reachable("localhost", new_port):
                emit({"event": "screenshare.error",
                      "message": f"localhost:{new_port} is not reachable. Is your local server running?"})
                return
        # Stop current if active, wait for FirstCall to confirm
        if screenshare_state and screenshare_state.active:
            await client.send({"type": "screenshare.stop"})
            confirmed = await screenshare_state.wait_stopped(timeout=5.0)
            if not confirmed:
                emit_err("screenshare.swap: stop timeout (5s) — proceeding anyway")
        # Build new URL. Cache-bust ONLY the local tunnel URL — external
        # URLs pass through unchanged (signed URLs would break, and a swap
        # to a different external URL already triggers a fresh load).
        if new_port and tunnel_client and tunnel_base_url:
            tunnel_client.screenshare_port = new_port
            final_url = _cache_busted_url(tunnel_base_url + "/screenshare/")
            emit_err(f"Screenshare swapped to localhost:{new_port}")
        else:
            final_url = new_url
        if screenshare_state:
            screenshare_state.mark_starting(new_port if tunnel_client and tunnel_base_url else 0)
        await client.send({
            "type": "screenshare.start",
            "url": final_url,
        })


async def _ws_answers(ws, timeout: float = 5.0) -> bool:
    """True if the other side answers a ping. Right after a network drop a dead connection can
    still look open, and whatever is sent on it is lost."""
    if not _ws_is_open(ws):
        return False
    try:
        await asyncio.wait_for(await ws.ping(), timeout=timeout)
        return True
    except Exception:
        return False


async def _reshare_after_drop(client: "APIClient", tunnel_client, tunnel_base_url: str,
                              screenshare_state: ScreenshareState, done: asyncio.Event):
    """The tunnel is back after a network drop: share the local page again if it was being shared
    (a page loaded during the drop shows an error and does not reload by itself). Once per drop."""
    state = screenshare_state
    if not (state.active and state.port):
        return  # nothing shared, or a public URL, which doesn't use the tunnel
    starts = state.starts
    while state.bot_away or not await _ws_answers(client.ws):  # needs the command line and the bot
        if done.is_set():
            return
        await asyncio.sleep(1)
    async with state.lock:
        if done.is_set() or not (state.active and state.port) or state.starts != starts:
            return  # the agent stopped it or shared something else meanwhile
        port = state.port
        if not _is_port_reachable("localhost", port):
            emit({"event": "screenshare.error",
                  "message": f"localhost:{port} is not reachable. Is your local server running?"})
            return
        emit_err(f"Connection is back — sharing localhost:{port} again")
        state.resharing = True
        try:
            await client.send({"type": "screenshare.stop"})
            if not await state.wait_stopped(timeout=5.0):
                emit_err("re-share: stop timeout (5s) — proceeding anyway")
            tunnel_client.screenshare_port = port
            state.mark_starting(port)
            await client.send({"type": "screenshare.start",
                               "url": _cache_busted_url(tunnel_base_url + "/screenshare/")})
        finally:
            state.resharing = False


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
                     pending_tts: set,
                     batch_queue: deque,
                     tunnel_client: BridgeTunnelClient = None, tunnel_base_url: str = "",
                     barge_in: "BargeInState" = None,
                     screenshare_state: ScreenshareState = None,
                     sent_chats: deque = None,
                     auto_thinking: "AutoThinking" = None,
                     gate_raise_hand: "GateRaiseHand" = None,
                     template_server: "TemplateServer" = None,
                     collaborative: bool = False,
                     realtime: bool = False):
    """Read commands from agent framework and forward to AgentCall.

    Includes barge-in prevention: tts.speak waits for the BargeInState to
    return to IDLE before sending. The gate is non-blocking with respect to
    OTHER commands — every tts.speak is dispatched as a background task that
    acquires a TTS-only lock, waits on the state machine, then forwards.
    Meanwhile send_chat / screenshare.* / webpage.* / set_state / mic / etc.
    continue to be processed inline. Multiple tts.speak commands stay in the
    order the agent sent them (the lock serializes them) so the agent's
    mental model is preserved.

    Uses a daemon thread with blocking sys.stdin.readline() + asyncio.Queue for
    cross-platform compatibility (asyncio.connect_read_pipe is broken on Windows
    per CPython issue #71019). Latency is sub-millisecond on all platforms.
    """
    loop = asyncio.get_running_loop()
    queue: asyncio.Queue = asyncio.Queue()

    # ── TTS dispatcher (non-blocking gate) ──
    # tts_lock serializes tts.speak forwards so the agent's ordering survives.
    # pending_tts (passed in by run_bridge) holds task refs so they aren't
    # GC'd before completion (per asyncio.create_task docs — tasks weakly
    # referenced by the event loop can otherwise be collected mid-flight).
    # Shared with run_bridge so its tts.interrupted handler can cancel
    # queued tasks when the user confirms an interrupt.
    tts_lock = asyncio.Lock()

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

            # Accept both the `command` shorthand and the raw API `type` form;
            # resolve aliases (e.g. meeting.mic -> mic). See _stdin_command_name.
            command = _stdin_command_name(cmd)
            request_id = cmd.get("request_id", "")

            # Realtime: the bot talks by itself; only inject.natural, voice.context_update
            # and tasks.set steer it. Everything else voice-related is refused here.
            if realtime and command in REALTIME_REFUSED:
                _emit_command_error(command, REALTIME_REFUSED_MSG, request_id)
                if command == "tts.speak":
                    emit({"event": "tts.error", "reason": "not_in_realtime", "message": REALTIME_REFUSED_MSG})
                continue

            # Voice intelligence commands: collaborative / realtime. Forwarded
            # as-is; the reply is the backend's command.ack / command.error.
            if command in VOICE_COMMANDS:
                if collaborative or realtime:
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

            # Auto-thinking cleanup: any agent activity ends the thinking
            # state set by on_user_complete. tts.speak / set_state cancel
            # silently (their own visual takes over); other commands cancel
            # AND broadcast listening (no own visual). screenshot is a data-
            # gathering input — leave thinking active.
            if auto_thinking is not None:
                if command in ("tts.speak", "set_state"):
                    auto_thinking.cancel_silent()
                elif command in ("send_chat", "screenshare.start", "screenshare.stop",
                                 "screenshare.swap", "webpage.open", "webpage.close",
                                 "raise_hand", "mic", "leave"):
                    await auto_thinking.cancel_and_clear()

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
                await client.send({
                    "type": "screenshot.take",
                    "request_id": cmd.get("request_id", "screenshot"),
                })

            elif command in ("screenshare.start", "screenshare.stop", "screenshare.swap"):
                _emit_command_ack(command, request_id)
                # The lock waits for a re-share after a network drop to finish.
                async with (screenshare_state.lock if screenshare_state else contextlib.nullcontext()):
                    await _screenshare_command(command, cmd, client, tunnel_client,
                                               tunnel_base_url, screenshare_state)

            elif command == "webpage.open":
                _emit_command_ack(command, request_id)
                # Open a shareable webpage from a local port.
                # Participants open the URL in their own browser (interactive, clickable).
                port = cmd.get("port", 0)
                if port and tunnel_client and tunnel_base_url:
                    tunnel_client.webpage_port = port
                    webpage_url = tunnel_base_url + "/webpage/"
                    emit_err(f"Webpage tunneling localhost:{port}")
                    emit({"event": "webpage.opened", "url": webpage_url})
                else:
                    emit({"event": "webpage.error", "message": "webpage.open requires 'port' and an active tunnel"})

            elif command == "webpage.close":
                _emit_command_ack(command, request_id)
                # Close the shareable webpage.
                if tunnel_client:
                    tunnel_client.webpage_port = 0
                emit({"event": "webpage.closed"})

            elif command == "set_state":
                _emit_command_ack(command, request_id)
                # Manually set the avatar's voice state.
                # States: listening, actively_listening, thinking,
                #         waiting_to_speak, speaking, interrupted, contextually_aware
                # This is broadcast to all WS clients (including the avatar template).
                state = cmd.get("state", "listening")
                await client.send({
                    "type": "voice.state_update",
                    "state": state,
                })

            elif command == "tasks.set":
                _emit_command_ack(command, request_id)
                # Set the agent's current work-in-progress task list. Avatar
                # template polls /tasks.json every 2s and renders the list
                # below the status. Independent of all state machines —
                # this is a separate UI layer for "what the bot is working
                # on" alongside the voice state ("what it's doing right now").
                # Cap at 3 items, truncate each to 30 chars (defensive).
                # Empty list clears the list; tasks.set with no list also clears.
                raw_tasks = cmd.get("tasks", [])
                if not isinstance(raw_tasks, list):
                    raw_tasks = []
                tasks = [str(t)[:30] for t in raw_tasks[:3]]
                if template_server is not None:
                    template_server.current_tasks = tasks
                if realtime:
                    # The realtime voice answers "what are you working on?" from it.
                    await client.send({"type": "tasks.set", "tasks": raw_tasks[:10]})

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
                     webpage_url: str = "", screenshare_url: str = "",
                     template: str = "", ui_port: int = 0,
                     screenshare_port: int = 0,
                     max_duration: int = 0, alone_timeout: int = 0,
                     silence_timeout: int = 0, collaborative: dict = None,
                     voice_events: bool = False,
                     realtime: dict = None, transcript_events: bool = False,
                     reservation_id: str = "", zoom: dict = None):
    """Main bridge loop. collaborative = the call's collaborative config
    (voice intelligence speaks for the bot), None for direct. realtime = the
    realtime config (a realtime voice model speaks; agent.request asks the
    agent), None otherwise."""
    client = APIClient()
    done = asyncio.Event()
    template_server = None

    # ── Start local template server if needed ──
    if template and not webpage_url and not ui_port:
        template_server, ui_port = await start_template_server(template)
        if template_server is None:
            emit({"event": "error", "message": f"Failed to start template server for '{template}'"})
            await client.close()
            return
        emit_err(f"Template '{template}' serving on port {ui_port}")

    # ── Create call ──
    emit_err(f"Creating visual call for: {meet_url}")
    try:
        call = await client.create_call(
            meet_url, bot_name,
            webpage_url=webpage_url,
            ui_port=ui_port,
            screenshare_url=screenshare_url,
            screenshare_port=screenshare_port,
            max_duration=max_duration,
            alone_timeout=alone_timeout,
            silence_timeout=silence_timeout,
            collaborative=collaborative,
            realtime=realtime,
            reservation_id=reservation_id,
            zoom=zoom,
        )
    except Exception as e:
        emit({"event": "error", "message": str(e)})
        await client.close()
        return

    call_id = call["call_id"]
    call_token = call.get("call_token", "")
    tunnel_id = call.get("tunnel_id", "")
    tunnel_access_key = call.get("tunnel_access_key", "")
    tunnel_url = call.get("tunnel_url", "")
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

    # Note: the backend appends ?ws= and &name= to the tunnel URL when creating
    # the FirstCall bot. The template page reads these from window.location.search.
    # No client-side injection needed.

    # ── Start tunnel client if using local port (template or --ui-port) ──
    # With a public page the tunnel is only for what the agent shares from this computer.
    share_tunnel_url = call.get("screenshare_tunnel_url", "")
    tunnel_client = None
    tunnel_base_url = ""
    if tunnel_id and tunnel_access_key and (ui_port or share_tunnel_url):
        tunnel_ws = API_BASE.replace("https://", "wss://").replace("http://", "ws://")
        tunnel_ws_url = f"{tunnel_ws}/internal/tunnel/connect"
        tunnel_client = BridgeTunnelClient(
            tunnel_ws_url, tunnel_id, tunnel_access_key,
            ui_port=ui_port, screenshare_port=screenshare_port,
        )
        # Base URL for screenshare: .../k/{key}/ui/ or .../k/{key}/screenshare/ without the last part
        tunnel_base_url = (share_tunnel_url or tunnel_url).rstrip("/").rsplit("/", 1)[0]
        try:
            await tunnel_client.connect()
            emit_err("Tunnel client connected — waiting for bot to join")
        except Exception as e:
            # The call is already open, so don't quit: the bot joins (or can share) once the tunnel is there.
            emit({"event": "error", "message": f"Tunnel connection failed: {e}. Trying again."})
            tunnel_retry = asyncio.create_task(tunnel_client._reconnect())

    # ── Set up screenshare state (tracks active/stopped for screenshare.swap) ──
    screenshare_state = ScreenshareState(port=screenshare_port if tunnel_client else 0)
    # --screenshare-port: with a local page the bot shares it by itself; with a public page we ask.
    first_screen = screenshare_port if share_tunnel_url and not screenshare_url else 0

    # ── Set up VAD buffer (handler wired below, after auto_thinking exists) ──
    vad = VADBuffer(cooldown=vad_timeout)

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

    if tunnel_client:
        async def on_tunnel_back():
            await _reshare_after_drop(client, tunnel_client, tunnel_base_url, screenshare_state, done)
        tunnel_client.on_reconnect = on_tunnel_back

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

    # ── Auto-thinking ──
    # On every user.message, the bridge flips the avatar to "thinking" so the
    # user sees visible feedback during agent processing. Cleared on the
    # agent's next activity or after a 10s fallback. See AutoThinking above.
    # Collaborative: off — voice intelligence sends the real voice states.
    # Realtime: off too — the backend sends thinking / speaking / listening.
    auto_thinking = None if (collaborative or realtime is not None) else AutoThinking(client)

    async def on_user_complete(speaker: str, text: str, timestamp=None):
        """Called when VAD confirms user is done speaking."""
        emit_transcript({"event": "user.message", "speaker": speaker, "text": text}, timestamp)
        if auto_thinking is not None:
            await auto_thinking.trigger()

    vad.on_complete = on_user_complete

    # ── Gate raise-hand ──
    # Webpage mode has an avatar — flip to "waiting_to_speak" alongside
    # the meeting.raise_hand when the gate stays locked >10s.
    gate_raise_hand = GateRaiseHand(client, with_avatar_state=True)

    # ── TTS state shared between read_stdin (which adds tasks) and this
    # function's tts.interrupted handler (which cancels them). Created here
    # so both functions can reference it. ──
    pending_tts: set = set()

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
        client, done, pending_tts, batch_queue, tunnel_client, tunnel_base_url,
        barge_in, screenshare_state, sent_chats, auto_thinking, gate_raise_hand,
        template_server, collaborative=bool(collaborative), realtime=realtime is not None))

    async def stop_reading_when_done():  # don't wait for the next event after "leave"
        await done.wait()
        if client.ws:
            await client.ws.close()
    stop_task = asyncio.create_task(stop_reading_when_done())

    # ── Periodic batch timeout (safety net) ──
    # If a multi-sentence batch hasn't completed in 60s — e.g., backend's
    # ttsQueue dropped a sentence silently on overflow — emit tts.error for
    # all pending batches and clear the queue. Prevents permanent deadlock.
    # Stale backend tts.done events arriving after a timed-out batch flow
    # through the single-sentence passthrough; this is accepted minor noise.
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

                elif event_type == "call.bot_ready" or event_type == "call.state" and event.get("status") == "bot_ready":
                    # call.state: sent on every connect, so it also tells us when we missed call.bot_ready.
                    told = ready
                    ready = "event" if event_type == "call.bot_ready" else ready or "state"
                    # Not twice: after call.state, call.bot_ready is no news, and the other way round.
                    if not told or (told == "event" and event_type == "call.bot_ready"):
                        emit(bot_ready_event(event, call_id))
                        emit_err("Bot joined the meeting" + (f" on behalf of {event['zoom_name']}" if event.get("zoom_name") else ""))
                    if first_screen:
                        async def share_screen(port=first_screen):
                            async with screenshare_state.lock:
                                await _screenshare_command("screenshare.start", {"port": port}, client,
                                                           tunnel_client, tunnel_base_url, screenshare_state)
                        first_screen = 0  # once
                        first_share = asyncio.create_task(share_screen())

                # ── Zoom: the person the bot joined for left; Zoom removed the bot ──
                elif event_type == "call.zoom_rejoining":
                    screenshare_state.bot_away = True
                    emit({"event": "call.zoom_rejoining", "call_id": call_id,
                          "rejoin_until": event.get("rejoin_until", "")})
                    emit_err("Zoom: the person the bot joined for left; the bot is out and rejoins when they are back (up to 5 minutes)")

                elif event_type == "call.zoom_rejoined":
                    screenshare_state.bot_away = False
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
                    # speaker.name == bot_name: a participant who happens to
                    # share the bot's display name is still a real human and
                    # the agent must hear them.
                    if not text:
                        continue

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

                # ── Screenshare events ──
                elif event_type == "screenshare.started":
                    screenshare_state.mark_started()  # idempotent confirmation
                    emit({"event": "screenshare.started", "url": event.get("url", "")})
                    emit_err("Screenshare started")

                elif event_type == "screenshare.stopped":
                    screenshare_state.mark_stopped()  # unblocks any swap waiters
                    if tunnel_client:
                        # Now safe to clear — no more in-flight /screenshare/* fetches.
                        tunnel_client.screenshare_port = 0
                    if not screenshare_state.resharing:
                        emit({"event": "screenshare.stopped"})
                        emit_err("Screenshare stopped")

                elif event_type == "screenshare.error":
                    screenshare_state.mark_stopped()  # unblock waiters from a failed start/stop
                    emit({"event": "screenshare.error", "message": event.get("message", "unknown")})
                    emit_err(f"Screenshare error: {event.get('message', '')}")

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
                    # Cancel any queued/parked forward_tts_with_gate tasks so
                    # pre-interrupt tts.speak commands don't fire after the
                    # user confirmed an interrupt. Tasks awaiting on the
                    # barge-in gate get CancelledError injected at the next
                    # await; their `async with tts_lock` releases the lock
                    # cleanly via __aexit__. websockets handles mid-send
                    # cancellation cleanly (no connection corruption).
                    for task in list(pending_tts):
                        task.cancel()
                    pending_tts.clear()
                    batch_queue.clear()  # tts.interrupted terminates all pending batches
                    # Forward the played / not_played sentence lists to the
                    # agent. The agent decides what to do next based on what
                    # the participant heard vs. what was cut.
                    emit({
                        "event": "tts.interrupted",
                        "reason": event.get("reason", "user_speaking"),
                        "played": event.get("played", []),
                        "not_played": event.get("not_played", []),
                    })
                    if realtime is not None:
                        continue  # the realtime voice sets the avatar state itself
                    # Flip the avatar to "interrupted" (red). The page itself goes
                    # back to "listening" after 3 s unless the next event comes
                    # first (auto-thinking on user.message, backend auto-speaking
                    # on next tts.speak, or agent set_state).
                    await client.send({"type": "voice.state_update", "state": "interrupted"})

                # ── Collaborative voice intelligence ──
                # (barge-in gate, raise-hand and the red interrupted state above
                # only act on tts.speak, so they never run in collaborative.)
                elif (event_type in ("command.ack", "command.error") and event.get("command") in VOICE_COMMANDS
                      or event_type == "command.error" and event.get("command") == "tasks.set"):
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
                    emit({"event": "call.max_duration_warning", "minutes_remaining": event.get("minutes_remaining", 5)})
                    emit_err(f"Warning: call will end in {event.get('minutes_remaining', 5)} minutes (max duration)")

                elif event_type == "call.credits_low":
                    emit({"event": "call.credits_low", "balance_microcents": event.get("balance_microcents", 0), "estimated_minutes_remaining": event.get("estimated_minutes_remaining", 0)})
                    emit_err(f"Warning: credits low — estimated {event.get('estimated_minutes_remaining', 0)} minutes remaining")

                # ── Call ended ──
                elif event_type == "call.ended":
                    reason = event.get("reason", "unknown")
                    emit(call_ended_event(event))
                    emit_err(f"Call ended: {reason}" + (f" — {event['message']}" if event.get("message") else ""))
                    done.set()
                    break

            if not done.is_set():
                raise websockets.exceptions.ConnectionClosed(None, None)

        except websockets.exceptions.ConnectionClosed:
            if done.is_set():
                break
            emit_err("WebSocket disconnected, checking call status...")
            if await client.reconnect_ws(call_id, done):
                ws = client.ws
                # A call.zoom_rejoined sent during the drop never reached us: don't wait for it.
                screenshare_state.bot_away = False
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
    # Defensive clear — a final in-flight /tasks.json poll then returns empty.
    if template_server is not None:
        template_server.current_tasks = []
    if tunnel_client:
        await tunnel_client.close()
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
        description="AgentCall Visual Voice Bridge — avatar + screenshare in meetings",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Like bridge.py but with visual presence + screenshare. The bot joins with
an animated avatar and can screenshare URLs into the meeting.

Protocol (extends bridge.py):
  stdout: {"event": "user.message", ...}, {"event": "screenshare.started", ...}
  stdin:  {"command": "tts.speak", ...}, {"command": "screenshare.start", "url": "..."}

Examples:
  # Avatar template (no local server needed)
  python bridge-visual.py "https://meet.google.com/abc" --name Claude

  # Public webpage as avatar
  python bridge-visual.py "https://meet.google.com/abc" --webpage-url "https://your-site.com/avatar"

  # Local screenshare (agent runs local server on port 3001)
  python bridge-visual.py "https://meet.google.com/abc" --screenshare-port 3001

  # Share a URL during the call
  stdin: {"command": "screenshare.start", "url": "https://slides.google.com/..."}
  stdin: {"command": "screenshare.stop"}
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
    parser.add_argument("--webpage-url", default="", help="Public URL for bot's video feed (avatar page)")
    parser.add_argument("--screenshare-url", default="", help="Public URL for initial screenshare content")
    parser.add_argument("--template", default="pattern", help="Built-in UI template (default: pattern). Options: pattern, ring, orb, avatar, dashboard, blank, voice-agent.")
    parser.add_argument("--ui-port", type=int, default=0, help="Local port for bot's video feed (instead of --template or --webpage-url)")
    parser.add_argument("--screenshare-port", type=int, default=0, help="Local port for screenshare content")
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
             "fast join. Mode must match the reservation (webpage-av-screenshare). The bot always "
             "starts; a call.reservation event says if the reserved bot was used (claimed).")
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

    # If using local port or public URL, don't use template
    template = args.template
    if args.ui_port or args.webpage_url:
        template = ""

    asyncio.run(run_bridge(
        args.meet_url, args.name, voice, args.vad_timeout,
        webpage_url=args.webpage_url,
        screenshare_url=args.screenshare_url,
        template=template,
        ui_port=args.ui_port,
        screenshare_port=args.screenshare_port,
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
