"""Compress local videos with FFmpeg and verify the resulting MP4."""

import argparse
import json
import math
import os
import platform
import shlex
import shutil
import subprocess
import sys
import tempfile
from fractions import Fraction
from pathlib import Path


PROFILES = ("voice", "stereo", "action", "quality", "sample")
RECIPES = Path(__file__).resolve().parents[1] / "references" / "presets.md"


def recipe(section, source, target=None):
    """Tokenize only the bundled template. Insert filenames as literal arguments."""
    text = RECIPES.read_text(encoding="utf-8")
    marker = f"\n## {section}\n"
    if text.count(marker) != 1:
        raise ValueError(f"Expected one '{section}' recipe in {RECIPES}")
    block = text.split(marker, 1)[1].strip().splitlines()
    if len(block) < 3 or block[0] != "```text" or block[2] != "```":
        raise ValueError(f"Invalid recipe block for '{section}'")
    args = shlex.split(block[1])
    tool = "ffprobe" if section == "inspect" else "ffmpeg"
    pairs = set(zip(args, args[1:]))
    if (not args or args[0] != tool or args.count("INPUT") != 1 or
            args.count("-i") != 1 or ("-i", "INPUT") not in pairs or
            ("-protocol_whitelist", "file") not in pairs):
        raise ValueError(f"Invalid input options in '{section}'")
    if tool == "ffmpeg":
        if (target is None or args[-1] != "OUTPUT.mp4" or "-n" not in args or
                "-xerror" not in args or "-y" in args or "-ac" not in args):
            raise ValueError(f"Invalid output options in '{section}'")
        args[-1] = target
    args[args.index("INPUT")] = source
    return args


def run(name, *args):
    exe = shutil.which(name)
    if not exe:
        raise RuntimeError(f"{name} is missing. Put the FFmpeg tools on PATH.")
    result = subprocess.run(
        [exe, *args], stdin=subprocess.DEVNULL, capture_output=True,
        encoding="utf-8", errors="replace", shell=False,
    )
    # Some builds log media errors even when they return success.
    detail = result.stderr.strip()[-2000:]
    if result.returncode or (detail and ("-v", "error") in zip(args, args[1:])):
        raise RuntimeError(f"{name} reported an error (exit {result.returncode}). {detail}")
    return result.stdout


def number(value):
    try:
        result = float(value)
        return result if math.isfinite(result) else None
    except (TypeError, ValueError):
        return None


def kbps(stream):
    rate = number(stream.get("bit_rate"))
    return round(rate / 1000, 1) if rate else None


def axis_aligned(side, angle):
    """ffprobe can truncate 90.99 degrees to 90. Check the matrix as well."""
    if angle % 90:
        return False
    for item in side:
        if "displaymatrix" not in item:
            continue
        rows = item["displaymatrix"].strip().splitlines()
        try:
            a, b = map(int, rows[0].split(":", 1)[1].split()[:2])
            c, d = map(int, rows[1].split(":", 1)[1].split()[:2])
        except (IndexError, ValueError):
            return False
        if not ((a and d and not b and not c) or (b and c and not a and not d)):
            return False
    return True


def inspect(path):
    if not path.is_file():
        raise ValueError(f"Expected a local media file at {path}")
    media = json.loads(run(*recipe("inspect", path)))
    streams = media.get("streams", [])
    videos = [s for s in streams if s["codec_type"] == "video"
              and not s.get("disposition", {}).get("attached_pic")]
    if not videos:
        raise ValueError(f"No video stream in {path}")
    video = videos[0]
    audios = [s for s in streams if s["codec_type"] == "audio"]
    audio = audios[0] if audios else {}
    side = video.get("side_data_list", [])
    rotation = next((d["rotation"] for d in side if "rotation" in d),
                    video.get("tags", {}).get("rotate", 0))
    w, h = video["width"], video["height"]
    angle = number(rotation) or 0
    if abs(angle) % 180 == 90:
        w, h = h, w
    hdr = video.get("color_transfer") in ("smpte2084", "arib-std-b67") or any(
        "DOVI" in d.get("side_data_type", "") or "Dolby Vision" in d.get("side_data_type", "")
        for d in side
    )
    try:
        fps = round(float(Fraction(video.get("avg_frame_rate", "0/0"))), 4)
    except (TypeError, ValueError, ZeroDivisionError):
        fps = None
    seconds = number(media.get("format", {}).get("duration"))
    size = path.stat().st_size
    return {
        "path": str(path), "bytes": size, "mb": round(size / 1e6, 3),
        "seconds": seconds, "mb_per_minute": round(size * 60 / 1e6 / seconds, 2) if seconds else None,
        "video": video.get("codec_name"), "width": w, "height": h, "fps": fps,
        "axis_aligned": axis_aligned(side, angle),
        "video_seconds": number(video.get("duration")),
        "audio_seconds": number(audio.get("duration")),
        "pixel_format": video.get("pix_fmt"), "video_kbps": kbps(video), "hdr": hdr,
        "video_tracks": len(videos), "audio_tracks": len(audios),
        "subtitles": sum(s["codec_type"] == "subtitle" for s in streams),
        "audio_profile": audio.get("profile"),
        "audio": audio.get("codec_name"), "channels": audio.get("channels"), "audio_kbps": kbps(audio),
    }


def verify(before, after, channels, profile):
    long_edge, short_edge = (1920, 1080) if profile == "quality" else (1280, 720)
    if (after["video"] != "h264" or after["pixel_format"] != "yuv420p"
            or not 0 < (after["fps"] or 0) <= 30.001
            or max(after["width"], after["height"]) > long_edge
            or min(after["width"], after["height"]) > short_edge):
        raise RuntimeError("The output video does not match the requested preset.")
    if not after["axis_aligned"] or (before["width"] - before["height"]) * (after["width"] - after["height"]) < 0:
        raise RuntimeError("Output orientation changed.")
    if not after["seconds"] or after["seconds"] < 0:
        raise RuntimeError("Missing or invalid output duration.")
    # Extra tracks can extend a container well beyond the selected streams.
    keys = ["video_seconds"] + (["audio_seconds"] if before["audio_tracks"] else [])
    for key in keys:
        if before[key] is not None and after[key] is not None:
            if abs(before[key] - after[key]) > 1:
                raise RuntimeError(f"Duration mismatch for {key}.")
        elif (before["video_tracks"] == 1 and before["audio_tracks"] <= 1
              and not before["subtitles"] and before["seconds"]
              and abs(before["seconds"] - after["seconds"]) > 1):
            raise RuntimeError("Output duration check failed.")
    if before["audio_tracks"]:
        if after["audio"] != "aac" or after["channels"] != channels:
            raise RuntimeError("Expected AAC output with the requested channel count.")
    elif after["audio_tracks"]:
        raise RuntimeError("Unexpected audio in a silent clip.")


def publish(temp, target):
    # A hard link publishes an already verified file without replacing a concurrent writer.
    try:
        os.link(temp, target)
    except FileExistsError:
        raise
    except OSError:
        # FAT/exFAT and some shared folders do not support hard links.
        with temp.open("rb") as source, target.open("xb") as destination:
            try:
                shutil.copyfileobj(source, destination, length=1024 * 1024)
                destination.flush()
            except (OSError, KeyboardInterrupt):
                destination.close()
                target.unlink(missing_ok=True)
                raise


def configure_audio(command, before, profile):
    """Apply the quality recipe's audio rules and return expected output channels."""
    if not before["audio_tracks"]:
        return None, "silent"
    if profile == "quality":
        channels = before["channels"]
        if (before["audio"] == "aac" and before["audio_profile"] == "LC"
                and channels in (1, 2)):
            command[command.index("-c:a") + 1] = "copy"
            for option in ("-ar", "-ac", "-b:a"):
                i = command.index(option)
                del command[i:i + 2]
            return channels, "copy"
        if channels == 1:
            command[command.index("-ac") + 1] = "1"
    return int(command[command.index("-ac") + 1]), "encode"


def encode(source, target, profile):
    if target.suffix.lower() != ".mp4":
        raise ValueError("Choose a destination ending in .mp4.")
    if target.exists() or target.is_symlink():
        raise FileExistsError(f"Destination already exists. Choose a new filename: {target}")
    before = inspect(source)
    if before["hdr"]:
        raise ValueError("HDR detected. Select HDR preservation or an explicit tone map to SDR.")
    if not before["axis_aligned"]:
        raise ValueError("Non-standard display matrix. Use a dedicated rotation workflow.")
    warnings = []
    if before["video_tracks"] > 1 or before["audio_tracks"] > 1 or before["subtitles"]:
        warnings.append("Only the first video and first audio are kept. Soft subtitles are omitted.")
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".social-video-", dir=str(target.parent)) as folder:
        temp = Path(folder) / "encoded.mp4"
        command = recipe(profile, source, temp)
        channels, audio_mode = configure_audio(command, before, profile)
        if channels and (before["channels"] or 0) > channels:
            warnings.append(f"Audio downmixed to {channels} channel(s).")
        run(*command)
        after = inspect(temp)
        verify(before, after, channels, profile)
        publish(temp, target)
    after["path"] = str(target)
    saved = round(100 * (1 - after["bytes"] / before["bytes"]), 2)
    if saved <= 0:
        warnings.append("The copy is not smaller. Keep the original if it already fits.")
    return {"profile": profile, "audio_mode": audio_mode, "saved_percent": saved, "original": before,
            "result": after, "warnings": warnings}


def check():
    versions = {tool: run(tool, "-version").splitlines()[0] for tool in ("ffmpeg", "ffprobe")}
    with tempfile.TemporaryDirectory(prefix="social-video-check-") as directory:
        src = Path(directory) / "test source.mp4"
        dst = Path(directory) / "out.mp4"
        run("ffmpeg", "-nostdin", "-v", "error", "-n", "-f", "lavfi", "-i",
            "testsrc2=s=320x180:r=60:d=1", "-f", "lavfi", "-i", "sine=d=1",
            "-c:v", "libx264", "-preset", "ultrafast", "-c:a", "aac", src)
        result = encode(src, dst, "voice")["result"]
        run("ffmpeg", "-nostdin", "-v", "error", "-xerror", "-i", dst, "-f", "null", "-")
    return {"ok": True, "system": platform.system(), "python": platform.python_version(),
            **versions, "tested": [result[k] for k in ("video", "audio", "fps")]}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("check", help="Test FFmpeg and ffprobe on a temporary synthetic clip")
    probe = commands.add_parser("inspect", help="Read metadata without encoding")
    probe.add_argument("source", type=Path)
    export = commands.add_parser("encode", help="Create an SDR MP4 up to 1080p for quality or 720p otherwise")
    export.add_argument("source", type=Path)
    export.add_argument("destination", type=Path)
    export.add_argument("--profile", choices=PROFILES, default="stereo")
    args = parser.parse_args()
    try:
        if args.command == "check":
            output = check()
        elif args.command == "inspect":
            output = inspect(args.source.expanduser().absolute())
        else:
            output = encode(args.source.expanduser().absolute(),
                            args.destination.expanduser().absolute(), args.profile)
    except (OSError, RuntimeError, ValueError) as exc:
        print(json.dumps({"error": str(exc)}), file=sys.stderr)
        return 1
    print(json.dumps(output, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
