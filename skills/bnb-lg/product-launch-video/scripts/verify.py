#!/usr/bin/env python3
"""Local, read-only MP4 analysis. Outputs go to --out. No network or API calls."""

import argparse
import csv
import json
import math
import re
import subprocess
import sys
from fractions import Fraction
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont


LOCAL = ["-protocol_whitelist", "file", "-format_whitelist", "mov"]


def run(*argv):
    result = subprocess.run(argv, capture_output=True)
    if result.returncode:
        raise RuntimeError(result.stderr.decode(errors="replace")[-1500:])
    return result


def probe(movie, *opts):
    result = run("ffprobe", "-v", "error", *LOCAL, *opts, "-of", "json", movie)
    if result.stderr:
        raise RuntimeError(result.stderr.decode(errors="replace")[-1500:])
    return json.loads(result.stdout)


def write_csv(path, rows):
    with path.open("w", newline="", encoding="utf-8-sig") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)


def read_cues(path, count):
    rows = []
    with path.open(encoding="utf-8-sig", newline="") as f:
        for line, r in enumerate(csv.DictReader(f), 2):
            n = int(r["frame"])
            if not 0 <= n < count or not r["event"].strip() or not r["shot"].strip():
                raise ValueError(f"Invalid cue on line {line}. Use frames 0 to {count - 1}.")
            rows.append(dict(frame=n, event=r["event"].strip(), shot=r["shot"].strip()))
    if not rows:
        raise ValueError("Provide at least one cue with frame,event,shot.")
    return sorted(rows, key=lambda r: r["frame"])


def shot_samples(cues, count):
    starts = {0: cues[0]["shot"]}
    starts.update((c["frame"], c["shot"]) for c in cues)
    cuts = []
    for n, name in starts.items():
        if not cuts or name != cuts[-1][1]:
            cuts.append((n, name))
    shots = []
    for (start, name), (end, _) in zip(cuts, cuts[1:] + [(count, None)]):
        samples = [min(end - 1, start + int((end - start) * x)) for x in (0.13, 0.5, 0.87)]
        shots.append(dict(shot=name, start=start, end_exclusive=end, samples=samples))
    return shots


def contact_sheet(path, shots, stills, fps):
    # Labels stay portable even when the host has no CJK fonts. JSON keeps all shot names.
    font = Path(__file__).resolve().parents[1] / "assets/mono.ttf"
    try:
        label = ImageFont.truetype(str(font), 18)
    except OSError:
        label = ImageFont.load_default()
    sheet = Image.new("RGB", (1968, 414 * len(shots) + 18), "#141619")
    draw = ImageDraw.Draw(sheet)
    for i, shot in enumerate(shots):
        for j, n in enumerate(shot["samples"]):
            x, y = 12 + 652 * j, 16 + 414 * i
            if n in stills:
                sheet.paste(stills[n], (x, y))
            name = shot["shot"]
            name = name[:26] if name.isascii() else ""
            caption = f"{i + 1:02d}  {name}    F{n:04d}   {n / fps:.3f} s"
            if n not in stills:
                caption += "   MISSING"
            draw.text((x + 3, y + 369), caption, font=label, fill="#f0f1f3")
    sheet.save(path, quality=94, subsampling=0)


def spans(mask, minimum):
    """Return half-open intervals for sustained flags."""
    edges = np.flatnonzero(np.diff(np.r_[False, mask, False]))
    return [(int(a), int(b)) for a, b in edges.reshape(-1, 2) if b - a >= minimum]


def decode_video(movie, samples, portrait=False):
    # Passthrough prevents FFmpeg from hiding missing or duplicated timestamps by resampling.
    dims = (360, 640) if portrait else (640, 360)
    cmd = [
        "ffmpeg",
        "-v",
        "error",
        "-xerror",
        "-threads",
        "4",
        *LOCAL,
        "-i",
        movie,
        "-map",
        "0:v:0",
        "-filter_threads",
        "1",
        "-vf",
        f"scale={dims[0]}:{dims[1]}:flags=area",
        "-vsync",
        "0",
        "-pix_fmt",
        "rgb24",
        "-f",
        "rawvideo",
        "-",
    ]
    luma, motion, stills, previous = [], [], {}, None
    size = 640 * 360 * 3
    with subprocess.Popen(cmd, stdout=subprocess.PIPE) as p:
        while True:
            data = p.stdout.read(size)
            if not data:
                break
            if len(data) != size:
                raise RuntimeError("Incomplete decoded video frame.")
            im = Image.frombytes("RGB", dims, data)
            if len(luma) in samples:
                if portrait:
                    display = Image.new("RGB", (640, 360), "#202020")
                    display.paste(im.resize((202, 360), Image.Resampling.LANCZOS), (219, 0))
                    stills[len(luma)] = display
                else:
                    stills[len(luma)] = im
            y = np.asarray(im.convert("L"), dtype=np.int16)
            luma.append(float(y.mean()))
            motion.append(float(np.abs(y - previous).mean()) if previous is not None else 0.0)
            previous = y
    if p.returncode or not luma:
        raise RuntimeError(f"Video decode stopped at frame {len(luma)}.")
    return np.array(luma), np.array(motion), stills


def db(value):
    return round(20 * math.log10(max(float(value), 1.0e-6)), 3)


def decode_audio(movie, stream, warnings, errors):
    sr, channels = int(stream["sample_rate"]), int(stream["channels"])
    cmd = ["ffmpeg", "-nostats", "-xerror", *LOCAL, "-i", movie, "-map", "0:a:0"]
    pcm = run(*cmd, "-f", "f32le", "-").stdout
    audio = np.frombuffer(pcm, dtype="<f4").reshape(-1, channels)
    if not audio.size or not np.all(np.isfinite(audio)):
        raise RuntimeError("Audio samples missing or invalid.")
    # Only read input statistics from the meter. The output is discarded.
    meter = run(
        *cmd, "-af", "loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"
    ).stderr.decode(errors="replace")
    measured = json.loads(re.findall(r'\{\s*"input_i"[^}]*\}', meter)[-1])

    def stat(key):
        value = float(measured[key])
        return value if math.isfinite(value) else None

    # Keep channels separate when measuring energy, including for opposite-phase audio.
    power = np.mean(np.square(audio, dtype=np.float64), axis=1)
    hop = max(1, round(sr * 0.005))
    blocks = np.arange(0, len(power), hop)
    rms = np.sqrt(np.add.reduceat(power, blocks) / np.diff(np.r_[blocks, len(power)]))
    # A transient is a positive RMS step over the preceding four 5 ms blocks.
    past = np.convolve(rms, [0.25] * 4, mode="full")
    onset = np.maximum(0, rms - np.r_[0.0, past[: len(rms) - 1]])
    silence = spans(rms < 0.001, math.ceil(0.25 * sr / hop))
    quiet = [[round(a * hop / sr, 4), round(min(len(power), b * hop) / sr, 4)] for a, b in silence]
    stats = dict(
        decoded_samples_per_channel=len(power),
        decoded_seconds=round(len(power) / sr, 6),
        sample_peak_dbfs=db(np.max(np.abs(audio))),
        rms_dbfs=db(np.sqrt(power.mean())),
        integrated_lufs=stat("input_i"),
        true_peak_dbtp=stat("input_tp"),
        range_lu=stat("input_lra"),
        silence_seconds=quiet,
    )
    if stats["rms_dbfs"] <= -60:
        errors.append("Audio is effectively silent.")
    if quiet:
        warnings.append(
            f"{len(quiet)} quiet interval(s) at least 250 ms. Inspect audio.silence_seconds."
        )
    if stats["true_peak_dbtp"] is not None and stats["true_peak_dbtp"] > -1:
        warnings.append("True peak above -1 dBTP. Check headroom.")
    if stats["integrated_lufs"] is None or not -22 <= stats["integrated_lufs"] <= -10:
        warnings.append("Check integrated loudness against the intended delivery level.")
    return stats, power, blocks, onset


def analyze(args, report):
    movie, fps, duration, out = args.movie, args.fps, args.duration, args.out
    warnings, errors = report["warnings"], report["errors"]
    count = round(duration * fps)
    cues = read_cues(args.cues, count)
    shots = shot_samples(cues, count)
    meta = probe(movie, "-show_streams", "-show_format")
    streams = meta["streams"]
    v = next(s for s in streams if s["codec_type"] == "video")
    a = next(s for s in streams if s["codec_type"] == "audio")
    fmt = meta["format"]
    report.update(
        target=dict(seconds=duration, frames=count, fps=fps, size=args.size),
        container_seconds=float(fmt["duration"]),
        shots=shots,
    )
    keys = (
        "codec_name",
        "width",
        "height",
        "pix_fmt",
        "start_time",
        "duration",
        "avg_frame_rate",
        "r_frame_rate",
        "nb_frames",
        "sample_rate",
        "channels",
        "channel_layout",
    )
    report["streams"] = [{k: s[k] for k in keys if k in s} for s in (v, a)]
    if "mp4" not in fmt["format_name"].split(","):
        errors.append("Expected an MP4 container.")
    if v["codec_name"] != "h264" or f"{v['width']}x{v['height']}" != args.size:
        errors.append(f"Expected H.264 at {args.size}.")
    if a["codec_name"] != "aac" or int(a["sample_rate"]) != 48000 or a["channels"] != 2:
        errors.append("Expected AAC, 48 kHz, stereo.")
    if a.get("channel_layout", "stereo") != "stereo":
        errors.append("Unexpected audio channel layout.")
    if abs(float(Fraction(v["avg_frame_rate"])) - fps) > 0.001:
        errors.append(f"Expected {fps} fps.")
    for name, stream in (("container", fmt), ("audio", a), ("video", v)):
        if "duration" in stream and abs(float(stream["duration"]) - duration) > 1 / fps:
            errors.append(f"{name} duration differs by over one frame.")
    frames = probe(
        movie,
        "-select_streams",
        "v:0",
        "-show_frames",
        "-show_entries",
        "frame=best_effort_timestamp_time",
    )["frames"]
    y, motion, stills = decode_video(
        movie, {n for s in shots for n in s["samples"]}, v["height"] > v["width"]
    )
    n = len(y)
    if n != count or len(frames) != n:
        errors.append(f"Expected {count} frames, decoded {n}, probed {len(frames)}.")
    pts = np.array([float(r.get("best_effort_timestamp_time", "nan")) for r in frames[:n]])
    pts = np.pad(pts, (0, n - len(pts)), constant_values=np.nan)
    grid = np.arange(n) / fps
    invalid = np.flatnonzero(~np.isfinite(pts) | (np.abs(pts - grid) > 0.1 / fps)).tolist()
    if invalid:
        warnings.append(f"{len(invalid)} missing or off-grid frame timestamps.")
    flags = dict(
        dark=spans(y < 3, math.ceil(fps * 0.2)),
        bright=spans(y > 252, math.ceil(fps * 0.2)),
        hold=spans(motion < 0.035, math.ceil(fps * 0.75)),
    )
    for key, periods in flags.items():
        if periods:
            warnings.append(
                f"{key} interval(s) in frames [start, end): {periods}. Check artistic intent."
            )
    report["video"] = dict(
        decoded_frames=n,
        probed_frames=len(frames),
        timestamp_flags=invalid,
        flagged_ranges=flags,
        luma_min=round(float(y.min()), 3),
        luma_max=round(float(y.max()), 3),
        mean_motion=round(float(motion.mean()), 4),
    )
    contact_sheet(out / "contact-sheet.jpg", shots, stills, fps)
    stats, power, blocks, onset = decode_audio(movie, a, warnings, errors)
    report["audio"] = stats
    if abs(stats["decoded_seconds"] - duration) > 1 / fps:
        errors.append("Decoded audio length differs by over one frame.")
    sr = int(a["sample_rate"])
    start = float(a.get("start_time", 0))
    if abs(start - float(v.get("start_time", 0))) > 0.5 / fps:
        warnings.append("Audio and video start times differ by more than half a frame.")

    def level(lo, hi):
        # Use the declared constant frame grid. Out-of-bounds samples never wrap around.
        left = max(0, round((lo / fps - start) * sr))
        right = max(0, round((hi / fps - start) * sr))
        power_slice = power[left:right]
        i, j = np.searchsorted(blocks, [left, right])
        peak = int(i + onset[i:j].argmax()) if i < j else None
        return dict(
            rms_dbfs=db(np.sqrt(power_slice.mean())) if power_slice.size else None,
            transient_rise=round(float(onset[peak]), 6) if peak is not None else None,
            transient_s=round(start + blocks[peak] / sr, 6)
            if peak is not None and onset[peak] > 0
            else None,
        )

    rows = [
        dict(
            frame=i,
            pts_s=float(pts[i]) if np.isfinite(pts[i]) else None,
            luma=round(float(y[i]), 3),
            motion=round(float(motion[i]), 5),
            **level(i, i + 1),
        )
        for i in range(n)
    ]
    write_csv(out / "frames.csv", rows)
    hits = []
    for cue in cues:
        f = cue["frame"]
        lo, hi = max(0, f - 2), min(n, f + 3)
        hit = dict(
            **cue,
            time_s=round(f / fps, 6),
            first_frame=lo,
            last_frame=hi - 1,
            motion_peak=None,
            motion_offset_frames=None,
            rms_dbfs=None,
            transient_rise=None,
            transient_s=None,
            transient_offset_ms=None,
        )
        if lo < hi:
            k = lo + int(np.argmax(motion[lo:hi]))
            hit.update(
                level(lo, hi),
                motion_peak=round(float(motion[k]), 5),
                motion_offset_frames=k - f if motion[k] > 0 else None,
            )
            if hit["transient_s"] is not None:
                hit["transient_offset_ms"] = round(1000 * (hit["transient_s"] - f / fps), 2)
        hits.append(hit)
    report["cues"] = hits
    write_csv(out / "cues.csv", hits)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("movie", type=Path)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--cues", type=Path, required=True)
    parser.add_argument("--duration", type=float, default=28.0)
    parser.add_argument("--fps", type=float, default=30.0)
    parser.add_argument("--size", default="1920x1080")
    args = parser.parse_args()
    if not args.movie.is_file() or not args.cues.is_file():
        parser.error("Provide local files")
    args.movie = args.movie.resolve()
    if args.out.exists() and any(args.out.iterdir()):
        parser.error("Use an empty destination")
    if args.fps <= 0 or args.duration <= 0 or round(args.fps * args.duration) < 1:
        parser.error("Positive fps and duration required.")
    outputs = {
        str((args.out / name).resolve())
        for name in ["frames.csv", "cues.csv", "contact-sheet.jpg", "report.json"]
    }
    if any(str(p.resolve()) in outputs for p in [args.cues, args.movie]):
        parser.error("Use a separate output directory to avoid overwriting an input file.")
    args.out.mkdir(parents=True, exist_ok=True)
    report = dict(movie=args.movie.name, errors=[], warnings=[], manual_review_required=True)
    try:
        analyze(args, report)
        code = int(bool(report["errors"]))
    except (RuntimeError, StopIteration, json.JSONDecodeError) as exc:
        report["errors"].append(str(exc) or "Missing required video or audio stream.")
        code = 1
    except (OSError, KeyError, IndexError, ValueError, ZeroDivisionError, AttributeError) as exc:
        report["errors"].append(f"{type(exc).__name__}: {exc}")
        code = 2
    report["technical_pass"] = code == 0
    path = args.out / "report.json"
    path.write_text(
        json.dumps(report, ensure_ascii=False, indent=2, allow_nan=False) + "\n", encoding="utf-8"
    )
    print(f"{path} | technical_pass={code == 0} | manual review required")
    for name in ("errors", "warnings"):
        for message in report[name]:
            print(f"{name}: {message}")
    return code


if __name__ == "__main__":
    sys.exit(main())
