#!/usr/bin/env python3
"""Main orchestrator — creates a call, starts tunnel, streams events."""

import argparse
import asyncio
import json
import os
import signal
import sys
import threading
from pathlib import Path
from typing import Optional

from agentcall import AgentCallClient
from reconnect import check_call_active, handshake_status, log_retry, retry_delay
from tunnel import TunnelClient, _ws_is_open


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


STATE_FILE = ".agentcall-state.json"

# The tunnel key comes only with a new call, so a restart can't reconnect the page.
PAGE_LOST = (
    "After a restart the page on this computer can't be reconnected, so what the bot shows may not work. "
    'End this call with {"type": "meeting.leave"} and start a new one.'
)

COLLABORATIVE_VOICES = ("voice.heart", "voice.bella", "voice.echo", "voice.eric")
REALTIME_VOICES = ("female.breezy", "female.firm", "female.bright", "male.upbeat", "male.firm", "male.calm")
REALTIME_DEFAULT_VOICE = "female.breezy"
INTERRUPTION_WINDOW_MS = 500


def loud_frames(pct):
    """Loud 20 ms frames needed within the 500 ms window for --interruption-loudness pct."""
    window = INTERRUPTION_WINDOW_MS // 20
    return max(1, -(-window * pct // 100))


def parse_args(argv=None):
    parser = argparse.ArgumentParser(description="Join a meeting as an AI bot")
    parser.add_argument("meet_url", help="Meeting URL (Google Meet, Teams, Zoom)")
    parser.add_argument("--mode", default="audio",
                        choices=["audio", "webpage-audio", "webpage-av", "webpage-av-screenshare"])
    parser.add_argument("--voice-strategy", default=None,
                        choices=["collaborative", "direct", "realtime"],
                        help="realtime (default); direct for listen-only / note-taking calls")
    parser.add_argument("--bot-name", default="Agent")
    parser.add_argument("--port", type=int, default=3000)
    parser.add_argument("--screenshare-port", type=int, default=0, help="Local port of the shared screen (default 3001)")
    parser.add_argument("--template", help=argparse.SUPPRESS)  # only to say where it works
    parser.add_argument("--webpage-url", default="")
    parser.add_argument("--screenshare-url", default="")
    parser.add_argument("--transcription", action="store_true", default=True)
    parser.add_argument("--no-transcription", action="store_false", dest="transcription")
    parser.add_argument("--trigger-words", default="")
    parser.add_argument("--context", default="")
    parser.add_argument("--voice", default="", help="Realtime: voice ID (default female.breezy)")
    parser.add_argument("--audience", default="auto", choices=["auto", "one-on-one", "team"],
                        help="Realtime: who the bot answers (default auto)")
    parser.add_argument("--search", default="on", choices=["on", "off"],
                        help="Realtime: let the voice look up current facts on the web (default on)")
    parser.add_argument("--languages", default="",
                        help="Realtime: comma-separated languages the bot may speak, first is default")
    parser.add_argument("--interruption-loudness", type=int, default=None, metavar="PCT",
                        help="Realtime: 0-100 %% of the first 500 ms that must be loud to stop the bot (default 55)")
    parser.add_argument("--barge-in-prevention", default="on", choices=["on", "off"],
                        help="Collaborative: wait for people to stop talking before speaking (default on)")
    parser.add_argument("--max-duration", type=int, default=0,
                        help="Max call duration in minutes (default: plan limit)")
    parser.add_argument("--alone-timeout", type=int, default=0,
                        help="Leave if alone for N seconds (default: 120)")
    parser.add_argument("--silence-timeout", type=int, default=0,
                        help="Leave if silent for N seconds (default: 300)")
    parser.add_argument("--reservation-id", default="",
                        help="Start on a reserved bot (res_..., see reserve.py); mode must match")
    parser.add_argument("--zoom-join", default="auto", choices=["auto", "obf", "browser"],
                        help="Zoom only: auto (default); browser if the user won't attend; obf = on behalf of a connected user only")
    parser.add_argument("--zoom-connections", default="",
                        help="Zoom only: comma-separated connection ids (zoom.py list), up to 3 people who will attend")
    parser.add_argument("--api-url", default="https://api.agentcall.dev")
    args = parser.parse_args(argv)
    if args.template is not None:
        parser.error("run.sh has no --template: bridge-visual.py shows the built-in designs, e.g. "
                     "python scripts/python/bridge-visual.py <meet-url> --template ring")
    if args.voice_strategy is None:
        # Without --voice-strategy, a direct TTS voice such as af_heart keeps direct.
        args.voice_strategy = "direct" if args.voice and args.voice not in REALTIME_VOICES else "realtime"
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
    elif args.voice_strategy == "collaborative":
        voice = args.voice or "voice.heart"
        if voice not in COLLABORATIVE_VOICES:
            parser.error(f"--voice {voice} is not a collaborative voice; use one of: {', '.join(COLLABORATIVE_VOICES)}")
    return args


def build_create_params(args):
    """The POST /v1/calls body for the parsed join.py options."""
    create_params = {
        "meet_url": args.meet_url,
        "bot_name": args.bot_name,
        "mode": args.mode,
        "voice_strategy": args.voice_strategy,
        "transcription": args.transcription,
    }

    if args.mode != "audio":
        if args.webpage_url:
            create_params["webpage_url"] = args.webpage_url
        else:
            create_params["ui_port"] = args.port
        if args.screenshare_url:
            create_params["screenshare_url"] = args.screenshare_url
        else:
            create_params["screenshare_port"] = args.screenshare_port or 3001

    if args.reservation_id:
        create_params["reservation_id"] = args.reservation_id

    zoom_ids = [c.strip() for c in args.zoom_connections.split(",") if c.strip()]
    if args.zoom_join != "auto" or zoom_ids:
        create_params["zoom"] = {"join_method": args.zoom_join}
        if zoom_ids:
            create_params["zoom"]["connection_ids"] = zoom_ids

    if args.max_duration > 0:
        create_params["max_duration"] = args.max_duration * 60000
    if args.alone_timeout > 0:
        create_params["alone_timeout"] = args.alone_timeout * 1000
    if args.silence_timeout > 0:
        create_params["silence_timeout"] = args.silence_timeout * 1000

    if args.voice_strategy == "collaborative":
        trigger_words = [w.strip() for w in args.trigger_words.split(",") if w.strip()]
        create_params["collaborative"] = {
            "trigger_words": trigger_words,
            "barge_in_prevention": args.barge_in_prevention == "on",
            "voice": args.voice or "voice.heart",
            "context": args.context,
        }
    elif args.voice_strategy == "realtime":
        # The realtime voice hears and transcribes the meeting itself.
        create_params["transcription"] = False
        realtime = {
            "voice": args.voice or REALTIME_DEFAULT_VOICE,
            "trigger_words": [w.strip() for w in args.trigger_words.split(",") if w.strip()],
            "audience": args.audience,
            "search": args.search == "on",
            "vad_confirm_ms": INTERRUPTION_WINDOW_MS,
            "vad_min_loud_frames": loud_frames(55 if args.interruption_loudness is None else args.interruption_loudness),
        }
        if args.context:
            realtime["context"] = args.context
        langs = [l.strip() for l in args.languages.split(",") if l.strip()]
        if langs:
            realtime["languages"] = langs
        create_params["realtime"] = realtime
    return create_params


async def main():
    _fix_stdio_encoding()
    args = parse_args()
    api_key = os.environ.get("AGENTCALL_API_KEY", "")
    if not api_key:
        print("Error: AGENTCALL_API_KEY environment variable required", file=sys.stderr)
        sys.exit(1)

    client = AgentCallClient(api_key=api_key, base_url=args.api_url)

    # Check for existing state (crash recovery).
    call_id = check_existing_state()
    result = None  # the new call's details; stays None when an open call is picked up

    if call_id:
        print(json.dumps({"event": "recovering", "call_id": call_id}), flush=True)
        # Verify the call is still active. No answer is not "over": then we keep trying below.
        active, reason = await check_call_active(args.api_url, api_key, call_id)
        if not active and reason != "api_unreachable":
            reason = f"call already {reason}" if reason in ("ended", "error") else "call not found"
            print(json.dumps({"event": "recovery_failed", "reason": reason}), flush=True)
            cleanup_state()
            call_id = None

    if call_id is None:
        # Create call.
        create_params = build_create_params(args)

        try:
            result = await client.create_call(**create_params)
        except Exception as e:
            print(json.dumps({"event": "error", "message": str(e)}), flush=True)
            await client.close()
            sys.exit(1)

        call_id = result["call_id"]
        save_state(call_id, args)

        print(json.dumps({
            "event": "call.created",
            "call_id": call_id,
            "ws_url": result.get("ws_url", ""),
            "tunnel_url": result.get("tunnel_url", ""),
            "status": result.get("status", ""),
            # Name the bot joins under (the backend may adjust it for the platform).
            "bot_name": result.get("bot_name", args.bot_name),
            **({"bot_name_requested": result["bot_name_requested"]} if result.get("bot_name_requested") else {}),
        }), flush=True)

    # Start tunnel client if needed (not for public URLs).
    tunnel_client = None
    local_page = args.mode != "audio" and not args.webpage_url
    # A public page, but the shared screen comes from this computer: the tunnel is only for the screen.
    local_screen = bool(args.mode == "webpage-av-screenshare" and args.webpage_url
                        and args.screenshare_port and not args.screenshare_url)
    share_url = (result or {}).get("screenshare_tunnel_url", "") if local_screen else ""  # shared once the bot has joined
    if (local_page and result) or share_url:
        tunnel_ws_url = args.api_url.replace("https://", "wss://").replace("http://", "ws://")
        tunnel_ws_url += "/internal/tunnel/connect"
        tunnel_client = TunnelClient(
            tunnel_ws_url=tunnel_ws_url,
            tunnel_id=result.get("tunnel_id", ""),
            tunnel_access_key=result.get("tunnel_access_key", ""),
            local_port=args.port if local_page else 0,
            screenshare_port=args.screenshare_port or 3001,
        )
        try:
            await tunnel_client.connect()
        except Exception as e:
            print(json.dumps({"event": "tunnel.error", "message": str(e)}), flush=True)
            tunnel_retry = asyncio.create_task(tunnel_client.reconnect())  # keep trying; the bot joins once it works

    # Signal handling for graceful shutdown.
    loop = asyncio.get_running_loop()
    for sig in (signal.SIGINT, signal.SIGTERM):
        try:
            loop.add_signal_handler(sig, lambda: asyncio.create_task(_shutdown(client, tunnel_client)))
        except NotImplementedError:
            # Windows event loops have no add_signal_handler. Ctrl+C still raises
            # KeyboardInterrupt there, which cancels main() and runs the cleanup below.
            break

    # Set up stdin reader for commands.
    leaving = asyncio.Event()  # the agent asked to leave
    stdin_task = asyncio.create_task(read_stdin(client, leaving))

    # Connect to WebSocket and stream events. A network drop does not end the call,
    # so keep coming back until AgentCall says it has ended (see reconnect.py).
    page_lost = (local_page or local_screen) and not result
    attempt = 0
    try:
        while True:
            connected = False
            error = "connection closed"
            status = 0
            try:
                async for event in client.connect_ws(call_id):
                    if not connected:
                        connected = True
                        attempt = 0
                        if leaving.is_set():  # asked while we were offline
                            await client.send_command({"type": "meeting.leave"})
                    print(json.dumps(event), flush=True)
                    if share_url and bot_is_in(event):
                        await client.send_command({"type": "screenshare.start", "url": share_url})
                        share_url = ""
                    # Only now: a command sent before the connection is open would be lost.
                    if page_lost:
                        page_lost = False
                        print(json.dumps({"event": "tunnel.error", "message": PAGE_LOST}), flush=True)

                    if event.get("event") == "call.ended" or event.get("type") == "call.ended":
                        return
            except Exception as e:
                error = str(e)
                status = handshake_status(e)

            if connected:
                print(json.dumps({"event": "ws.closed"}), flush=True)
            elif attempt == 0:
                print(json.dumps({"event": "ws.error", "message": error}), flush=True)
            if status in (404, 410):  # no live session for this call any more
                break
            if log_retry(attempt):
                print(f"[join] {error}; trying again until the call has ended...", file=sys.stderr, flush=True)
            await asyncio.sleep(retry_delay(attempt))
            attempt += 1
            active, reason = await check_call_active(args.api_url, api_key, call_id)
            if not active and reason != "api_unreachable":
                print(f"[join] call no longer active: {reason}", file=sys.stderr, flush=True)
                break
        print(json.dumps({"event": "call.ended", "reason": "connection_lost"}), flush=True)
    finally:
        stdin_task.cancel()
        if tunnel_client:
            await tunnel_client.close()
        await client.close()
        cleanup_state()


async def _shutdown(client, tunnel_client):
    """Graceful shutdown on signal."""
    if tunnel_client:
        await tunnel_client.close()
    await client.close()
    cleanup_state()
    sys.exit(0)


async def read_stdin(client: AgentCallClient, leaving: asyncio.Event):
    """Read commands from stdin and send via WebSocket. Sets `leaving` when the agent asks to leave.

    Uses a daemon thread with blocking sys.stdin.readline() + asyncio.Queue for
    cross-platform compatibility (asyncio.connect_read_pipe is broken on Windows
    per CPython issue #71019). Latency is sub-millisecond on all platforms.
    """
    loop = asyncio.get_running_loop()
    queue: asyncio.Queue = asyncio.Queue()
    stop = threading.Event()

    def reader_thread():
        while not stop.is_set():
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
        while True:
            line = await queue.get()
            if line is None:
                break  # EOF
            try:
                command = json.loads(line.strip())
                if command.get("type") == "meeting.leave":
                    leaving.set()  # sent again after a reconnect: it may get lost in a network drop
                if _ws_is_open(getattr(client, "_ws", None)):
                    await client.send_command(command)
                elif command.get("type") != "meeting.leave":
                    print(json.dumps(not_sent(command)), flush=True)
            except (json.JSONDecodeError, Exception):
                pass
    except asyncio.CancelledError:
        pass
    finally:
        stop.set()


def bot_is_in(event: dict) -> bool:
    """call.bot_ready, or call.state (sent on every connect) if we missed it."""
    name = event.get("event") or event.get("type")
    return name == "call.bot_ready" or (name == "call.state" and event.get("status") == "bot_ready")


def not_sent(command: dict) -> dict:
    """Tell the agent about a command that came while we were offline (it would be old news later)."""
    out = {"event": "command.error", "command": command.get("type", ""), "reason": "not_connected",
           "message": "No connection to the call right now, so this was not sent."}
    if command.get("request_id"):
        out["request_id"] = command["request_id"]
    return out


def check_existing_state() -> Optional[str]:
    """Check for existing call state from a previous crash. Expires after 24h."""
    try:
        path = Path(STATE_FILE)
        if path.exists():
            data = json.loads(path.read_text())
            # Check timestamp — expire after 24 hours.
            created = data.get("created_at", "")
            if created:
                from datetime import datetime, timezone
                ts = datetime.fromisoformat(created)
                age = datetime.now(timezone.utc) - ts
                if age.total_seconds() > 86400:  # 24 hours
                    cleanup_state()
                    return None
            return data.get("call_id")
    except Exception:
        pass
    return None


def save_state(call_id: str, args):
    """Save call state for crash recovery with timestamp."""
    from datetime import datetime, timezone
    Path(STATE_FILE).write_text(json.dumps({
        "call_id": call_id,
        "meet_url": args.meet_url,
        "mode": args.mode,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }))


def cleanup_state():
    """Remove state file after clean exit."""
    try:
        Path(STATE_FILE).unlink(missing_ok=True)
    except Exception:
        pass


if __name__ == "__main__":
    asyncio.run(main())
