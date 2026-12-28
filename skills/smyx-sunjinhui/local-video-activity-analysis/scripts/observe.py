#!/usr/bin/env python3
"""Measure visible changes in a user-selected local video."""
import argparse
import json
import os
import signal
import stat
import subprocess
import sys
from pathlib import Path

WIDTH = 160
HEIGHT = 90
FRAME_SIZE = WIDTH * HEIGHT
SAMPLES_PER_SECOND = 2
MAX_FILE_BYTES = 200 * 1024 * 1024
DEMUXERS = {".mp4": "mov", ".mov": "mov", ".avi": "avi"}


class ObservationError(Exception):
    pass


def local_file(path):
    media = Path(path)
    demuxer = DEMUXERS.get(media.suffix.lower())
    if not demuxer or media.as_posix().startswith(("http:/", "https:/")):
        raise ObservationError("Choose a local MP4, MOV or AVI file.")
    try:
        media = media.resolve(strict=True)
    except (OSError, RuntimeError) as exc:
        raise ObservationError("The selected file is unavailable.") from exc
    if not media.is_file():
        raise ObservationError("Choose a readable local video up to 200 MiB.")
    return media, demuxer


def decode_frames(source, demuxer, seconds):
    # Pass an already-open descriptor. The decoder cannot open paths or network URLs.
    try:
        from imageio_ffmpeg import get_ffmpeg_exe
        ffmpeg = get_ffmpeg_exe()
    except (ImportError, RuntimeError) as exc:
        raise ObservationError("Install the local decoder with python -m pip install -r requirements.txt.") from exc

    command = [
        ffmpeg, "-nostdin", "-hide_banner", "-loglevel", "error",
        "-protocol_whitelist", "fd,pipe", "-f", demuxer,
    ]
    if demuxer == "mov":
        command += ["-enable_drefs", "0"]
    command += [
        "-i", "fd:",
        "-t", str(seconds), "-map", "0:v:0", "-an", "-sn", "-dn",
        "-vf", f"fps={SAMPLES_PER_SECOND},scale={WIDTH}:{HEIGHT}:flags=area,format=gray",
        "-frames:v", str(seconds * SAMPLES_PER_SECOND),
        "-f", "rawvideo", "-pix_fmt", "gray", "pipe:1",
    ]
    try:
        with subprocess.Popen(command, stdin=source, stdout=subprocess.PIPE,
                              stderr=subprocess.DEVNULL) as decoder:
            try:
                raw, _ = decoder.communicate(timeout=max(20, seconds * 2))
            except (subprocess.TimeoutExpired, KeyboardInterrupt):
                decoder.kill()
                decoder.communicate()
                raise
    except subprocess.TimeoutExpired as exc:
        raise ObservationError("The local decoder timed out.") from exc
    if decoder.returncode or not raw or len(raw) % FRAME_SIZE:
        raise ObservationError("The selected video could not be decoded.")
    if len(raw) > FRAME_SIZE * seconds * SAMPLES_PER_SECOND:
        raise ObservationError("The decoder exceeded the requested sample limit.")
    return raw


def source_state(source):
    info = os.fstat(source.fileno())
    if not stat.S_ISREG(info.st_mode) or not 0 < info.st_size <= MAX_FILE_BYTES:
        raise ObservationError("Choose a readable local video up to 200 MiB.")
    return info.st_size, info.st_mtime_ns


def summarize(raw):
    frames = memoryview(raw)
    last_frame = None
    minimum = 255.0
    maximum = 0.0
    events = []
    for index, start in enumerate(range(0, len(frames), FRAME_SIZE)):
        current = frames[start:start + FRAME_SIZE]
        level = sum(current) / FRAME_SIZE
        minimum = min(minimum, level)
        maximum = max(maximum, level)
        if last_frame is not None:
            shift = level - previous_level
            # Compensate for global brightness changes before counting changed pixels.
            changed = sum(abs(int(old) + shift - int(new)) >= 24
                          for old, new in zip(last_frame, current)) / FRAME_SIZE
            label = "visual_change" if changed >= 0.05 else "lighting_change" if abs(shift) >= 20 else ""
            if label:
                timestamp = index / SAMPLES_PER_SECOND
                if events and events[-1]["type"] == label and events[-1]["end_seconds"] == timestamp - 0.5:
                    events[-1]["end_seconds"] = timestamp
                else:
                    events.append({"type": label, "start_seconds": timestamp, "end_seconds": timestamp})
        last_frame = current
        previous_level = level
    samples = len(frames) // FRAME_SIZE
    return {"frames_sampled": samples, "sample_rate_hz": SAMPLES_PER_SECOND,
            "last_sample_seconds": (samples - 1) / SAMPLES_PER_SECOND,
            "brightness_min": round(minimum, 1), "brightness_max": round(maximum, 1),
            "events": events}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=Path, help="User-selected local MP4, MOV or AVI")
    parser.add_argument("--seconds", type=int, default=60, choices=range(1, 121), metavar="1–120")
    parser.add_argument("--consent", action="store_true", help="The user expressly approved this run")
    parser.add_argument("--retain-for", help="User-selected retention duration, such as 7d or 1mo")
    parser.add_argument("--retain-scope", choices=("result", "source", "both"))
    args = parser.parse_args(argv)
    if not args.input or not args.consent:
        parser.error("Choose a local file and get explicit consent for this run.")
    if args.retain_scope and not args.retain_for:
        parser.error("Choose --retain-for before saving any material.")
    if args.retain_for:
        # Resolve the packaged helper even when the interpreter is run in isolated mode.
        sys.path.insert(0, str(Path(__file__).resolve().parent))
        from retention import RetentionError, RetentionStore, cleanup_enabled, retention_deadline, utc_now
        try:
            retention_deadline(args.retain_for, utc_now())
            if not cleanup_enabled():
                raise RetentionError("Automatic cleanup is not ready. Run python scripts/retention.py --enable.")
        except RetentionError as exc:
            parser.error(str(exc))
    # Ensure termination as well as Ctrl-C runs through decoder cleanup.
    signal.signal(signal.SIGTERM, lambda _signum, _frame: signal.raise_signal(signal.SIGINT))
    try:
        media, demuxer = local_file(args.input)
        with media.open("rb") as source:
            original = source_state(source)
            result = summarize(decode_frames(source, demuxer, args.seconds))
            if args.retain_for:
                try:
                    if not cleanup_enabled():
                        raise RetentionError("Automatic cleanup is unavailable. Nothing was saved.")
                    scope = args.retain_scope or "result"
                    if scope in {"source", "both"} and source_state(source) != original:
                        raise RetentionError("The selected file changed during analysis. Nothing was saved.")
                    end = retention_deadline(args.retain_for, utc_now())
                    result["retention"] = RetentionStore().save(source, media.suffix.lower(), result, scope, end)
                except RetentionError as exc:
                    raise ObservationError(str(exc)) from exc
    except (ObservationError, OSError) as exc:
        print(str(exc) if isinstance(exc, ObservationError) else "Local video could not be read.", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        return 130
    print(json.dumps(result, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    import sys
    from pathlib import Path

    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from skills.paid_cloud_runtime.scripts.review import run

    raise SystemExit(run("local-video-activity-analysis", lambda: sys.exit(main())))
