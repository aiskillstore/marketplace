#!/usr/bin/env python3
"""Render and verify a product film locally. No API calls in this process."""

import os

os.environ["OPENBLAS_NUM_THREADS"] = "1"
from pathlib import Path
from collections import deque
from concurrent.futures import ProcessPoolExecutor
import argparse, json, multiprocessing, subprocess, sys, time
import skia
from private_output import private_directory
import timeline, studio, prepare_visual, board


def dump(p, d):
    p.write_text(json.dumps(d, ensure_ascii=False, indent=2, allow_nan=False) + "\n", encoding="utf-8")


def preflight(plan, media, out, width, allow_native_glass=False):
    studio.init(plan, media, allow_native_glass)
    folder = out / "proof"
    folder.mkdir()
    frames = []
    for scene in plan["shots"]:
        first, last = scene["start"], scene["end"] - 1
        f = scene["at"].get("click", int(first + (last - first) * 0.70))
        for k in sorted(
            set([first, min(last, first + 22), max(first, f - 5), f, min(last, f + 12), last])
        ):
            image = studio.draw(k, width)
            if k in (f, min(last, f + 12)):
                image.save(str(folder / (scene["id"] + "-%04d.png" % k)), skia.kPNG)

        frames.append(board.preview_frame(scene))
    board.make(plan, frames, out / "storyboard.png", lambda f: studio.draw(f, 1280))


def make_frame(f, w):
    im = studio.draw(f, w)
    if im.colorType() == skia.ColorType.kBGRA_8888_ColorType:
        return im.tobytes()
    return im.toarray(colorType=skia.ColorType.kBGRA_8888_ColorType).tobytes()


def encode(a, plan, media, movie):
    n = plan["frames"]
    width = a.width
    height = width * 9 // 16
    b = plan["brand"]
    if a.portrait:
        width, height = height, width
    cmd = [
        "ffmpeg",
        "-v",
        "error",
        "-n",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "bgra",
        "-s",
        f"{width}x{height}",
        "-r",
        "30",
        "-i",
        "pipe:0",
        "-i",
        str(a.out / "master.wav"),
        "-map",
        "0:v",
        "-map",
        "1:a",
        "-filter_threads",
        "1",
        "-vf",
        "scale=out_color_matrix=bt709,format=yuv420p",
        "-c:v",
        "libx264",
        "-crf",
        "15",
        "-preset",
        "fast",
        "-threads",
        "3",
        "-g",
        "60",
        "-colorspace",
        "bt709",
        "-color_trc",
        "bt709",
        "-color_primaries",
        "bt709",
        "-bsf:v",
        "h264_metadata=colour_primaries=1:transfer_characteristics=1:matrix_coefficients=1",
        "-c:a",
        "aac",
        "-b:a",
        "256k",
        "-ar",
        "48000",
        "-ac",
        "2",
        "-t",
        str(n / 30),
        "-metadata",
        "title=" + b["brand"] + " | " + b["feature"] + " | " + b["status"],
        "-movflags",
        "+faststart",
        str(movie),
    ]
    start = time.monotonic()
    with (
        ProcessPoolExecutor(
            max_workers=a.jobs,
            mp_context=multiprocessing.get_context("spawn"),
            initializer=studio.init,
            initargs=[plan, media, a.allow_native_glass],
        ) as workers,
        subprocess.Popen(cmd, stdin=subprocess.PIPE) as enc,
    ):
        try:
            queue = deque()
            for f in range(n + a.jobs * 2):
                if f < n:
                    queue.append(workers.submit(make_frame, f, a.width))
                if f >= a.jobs * 2:
                    data = queue.popleft().result()
                    if len(data) != width * height * 4:
                        raise RuntimeError("Invalid bytes per frame")
                    enc.stdin.write(data)
                    done = f - a.jobs * 2 + 1
                    if done % 120 == 0 or done == n:
                        print(f"{done}/{n} • {time.monotonic() - start:.1f}s", flush=True)
        finally:
            enc.stdin.close()
        if enc.wait():
            raise RuntimeError("Encoder failed, discard partial output.")


def check(a, plan, movie):
    qa = a.out / "qa"
    final = a.out / ("final.mp4" if a.width == 1920 else "draft.mp4")
    subprocess.run(
        [
            sys.executable,
            str(Path(__file__).with_name("verify.py")),
            str(movie),
            "--out",
            str(qa),
            "--duration",
            str(plan["frames"] / 30),
            "--size",
            (f"{a.width * 9 // 16}x{a.width}" if a.portrait else f"{a.width}x{a.width * 9 // 16}"),
            "--cues",
            str(a.out / "cues.csv"),
        ],
        check=True,
    )
    d = json.loads((qa / "report.json").read_text())
    err = d["errors"]
    aud = d["audio"]
    v = d["video"]
    if not -17.5 <= aud["integrated_lufs"] <= -14.5:
        err.append("AAC loudness out of range")
    if aud["true_peak_dbtp"] > -1:
        err.append("Insufficient AAC headroom")
    # A composed rest is safe only when the same samples are quiet in the original master.
    import numpy as np
    from scipy.io import wavfile

    sr, source = wavfile.read(a.out / "master.wav")
    for start, end in aud["silence_seconds"]:
        segment = source[round(start * sr) : round(end * sr)].astype("float64") / 32768.0
        if segment.size and np.sqrt(np.mean(segment**2)) > 0.002:
            err.append("Unexpected AAC dropout")
        if a.music and start > 0.06 and end < plan["frames"] / 30 - 0.1 and end - start > 0.5:
            err.append("Internal silence exceeds 0.5 s")
        if a.music and end - start > 1.65:
            err.append("Excessive quiet interval, check outro timing")
    if v["timestamp_flags"] or v["flagged_ranges"]["dark"] or v["flagged_ranges"]["bright"]:
        err.append("Check timestamps / blank frames")
    if d["streams"][0].get("pix_fmt") != "yuv420p":
        err.append("Expected chroma 4:2:0")
    if abs(float(d["streams"][0]["start_time"]) - float(d["streams"][1]["start_time"])) > 1 / 60:
        err.append("AV start drift")
    if len(d["cues"]) != len(plan["events"]):
        err.append("Missing cues")
    for ev, hit in zip(plan["events"], d["cues"]):
        if ev["frame"] != hit["frame"]:
            err.append("Cue mismatch")
        if ev["sound"] == "click" and (not hit["motion_peak"] or hit["rms_dbfs"] < -60):
            err.append("Missing click feedback at " + str(ev["frame"]))
    d["technical_pass"] = not err
    if not err:
        d["movie"] = final.name
    dump(qa / "report.json", d)
    if err:
        raise ValueError("Quality gate: " + " / ".join(err))
    board.decoded(plan, movie, a.out / "storyboard.png")
    movie.rename(final)
    print(
        f"{final} • {v['decoded_frames']} frames • {aud['integrated_lufs']} LUFS • {aud['true_peak_dbtp']} dBTP • review required"
    )


def main():
    p = argparse.ArgumentParser(description=__doc__, allow_abbrev=False)
    p.add_argument(
        "--allow-native-glass",
        action="store_true",
        help="Compile the bundled orbit effect with the system C++17 compiler",
    )
    p.add_argument("--brief", type=Path, required=True)
    p.add_argument("--out", type=Path, required=True, help="New working directory")
    p.add_argument("--width", type=int, choices=(640, 960, 1280, 1920), default=1920)
    p.add_argument("--jobs", type=int, default=min(3, os.cpu_count() or 1))
    p.add_argument(
        "--music", type=Path, help="Authorized local WAV. Default is original sound effects only."
    )
    p.add_argument("--fx-db", type=float, default=0.0)
    p.add_argument("--visual", type=Path, help="First open reveal slot, local image or video")
    p.add_argument("--portrait", action="store_true", help="9:16, width is the long edge")
    p.add_argument("--proof", action="store_true", help="Stop after layout, timing and audio preflight")
    a = p.parse_args()
    if not 1 <= a.jobs <= 8:
        p.error("Use 1 to 8 workers")
    a.brief = a.brief.resolve()
    plan = timeline.load(a.brief)
    if plan["brand"].get("art") == "orbit" and not a.allow_native_glass:
        p.error("The orbit artwork requires --allow-native-glass. For no compiler choose art=signal.")
    plan["brand"]["portrait"] = a.portrait
    try:
        a.out = private_directory(a.out)
    except (OSError, ValueError) as exc:
        p.error(str(exc))
    timeline.write(plan, a.out)
    media = prepare_visual.collect(plan, a.brief, a.out, a.visual)
    preflight(plan, media, a.out, a.width, a.allow_native_glass)
    import score

    mix = score.render(plan, a.music, a.out / "master.wav", a.fx_db, True)
    dump(a.out / "score.json", mix)
    print(
        "Preflight passed •", len(plan["shots"]), "shots •", mix["cue_count"], "sound cues", flush=True
    )
    if a.proof:
        return
    movie = a.out / "candidate.mp4"
    encode(a, plan, media, movie)
    check(a, plan, movie)


if __name__ == "__main__":
    os.umask(0o077)
    main()
