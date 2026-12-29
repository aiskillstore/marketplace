#!/usr/bin/env python3
"""Build a frame-accurate stereo score from a shot plan and an authorized local WAV."""

import argparse
import hashlib
import json
import math
from pathlib import Path
import subprocess
import sys

import numpy as np
from scipy import ndimage, signal
from scipy.io import wavfile

if __package__:
    from .mix import SR, db, grain, measure, unit
else:
    from mix import SR, db, grain, measure, unit

MUSIC = None
FPS = 30
SPF = SR // FPS
# Maximum music duck in dB. Overlapping events share the greater reduction.
DUCK = {
    "": 0,
    "click": 2.0,
    "key": 0.7,
    "whoosh": 0.9,
    "hit": 1.0,
    "reveal": 1.4,
    "notify": 1.8,
    "tick": 0.6,
    "end": 1.2,
}


def validate(plan):
    if not isinstance(plan, dict) or plan.get("fps") != FPS:
        raise ValueError("fps must be 30")
    frames = plan.get("frames")
    if type(frames) is not int or not 360 <= frames <= 1800:
        raise ValueError("frames must be an integer from 360 to 1800")
    for k in ("bpm", "offset_ms"):
        v = plan.get(k, 0)
        if type(v) not in (int, float) or not math.isfinite(v):
            raise ValueError(f"{k} must be a finite number")
    if not 90 <= plan.get("bpm", 0) <= 145:
        raise ValueError("bpm must be in [90, 145]")
    if not isinstance(plan.get("events"), list):
        raise ValueError("events must be a list")
    for i, e in enumerate(plan["events"]):
        if not isinstance(e, dict) or type(e.get("frame")) is not int or not 0 <= e["frame"] < frames:
            raise ValueError(f"events[{i}].frame must be an integer inside the timeline")
        if not all(isinstance(e.get(k), str) for k in ("sound", "shot", "event")):
            raise ValueError(f"events[{i}] requires string sound, shot, event")
        if e["sound"] not in DUCK:
            raise ValueError(f"events[{i}].sound unsupported: {e['sound']!r}")


def read_music(path, n):
    rate, raw = wavfile.read(path)
    if raw.ndim == 1:
        raw = raw[:, None]
    if raw.ndim != 2 or raw.shape[1] not in (1, 2) or rate <= 0:
        raise ValueError("Use a valid mono or stereo WAV")
    duration = len(raw) / rate
    if len(raw) * SR < rate * n:
        raise ValueError(
            f"Music too short ({duration:.3f}s). Supply an authorized WAV of "
            f"at least {n / SR:.6f}s. No looping or padding was applied."
        )
    x = raw[: math.ceil(n * rate / SR)].astype(float)
    if raw.dtype.kind == "i":
        x /= 2 ** (8 * raw.dtype.itemsize - 1)
    elif raw.dtype == np.uint8:
        x = (x - 128) / 128
    elif raw.dtype.kind != "f":
        raise ValueError("Use PCM or floating-point WAV")
    if rate != SR:
        g = math.gcd(rate, SR)
        x = signal.resample_poly(x, SR // g, rate // g, axis=0)[:n]
    if x.shape[1] == 1:
        x = np.repeat(x, 2, axis=1)
    if not np.isfinite(x).all() or np.mean(x * x) < 1e-10:
        raise ValueError("Music is silent or invalid")
    return x, duration


def pulse(x, plan):
    """Estimate pulse from the recording, then compare it with the planned phase."""
    h = signal.sosfilt(signal.butter(2, 900, fs=SR, output="sos"), x, axis=0)
    rms = np.sqrt((h[: len(h) // 96 * 96].reshape(-1, 192) ** 2).mean(1))
    z = ndimage.gaussian_filter1d(rms, 1.5)
    flux = np.maximum(z - np.r_[np.zeros(3), z[:-3]], 0)
    y = flux - flux.mean()
    ac = signal.correlate(y, y)[len(y) - 1 :]
    ac /= max(ac[0], 1e-12)
    # 2 ms bins. Refine the period across several repetitions to reduce tempo drift.
    base = 206 + int(ac[206:335].argmax())
    lags, weights = [], []
    for k in range(1, min(20, len(ac) // (2 * base)) + 1):
        start = base * k - (3 + k)
        p = start + int(ac[start : base * k + 4 + k].argmax())
        a, b, c = ac[p - 1 : p + 2]
        frac = np.clip(0.5 * (a - c) / (a - 2 * b + c), -0.5, 0.5) if 2 * b > a + c else 0.0
        lags.append((p + frac) / k)
        weights.append(max(0.0, b) ** 2 * k)
    period = float(np.average(lags, weights=weights)) if sum(weights) else base
    bins = round(period)
    phases = np.rint(np.arange(len(flux)) * bins / period).astype(int) % bins
    folded = np.bincount(phases, weights=flux, minlength=bins)
    phase = int(np.argmax(ndimage.gaussian_filter1d(folded, 1, mode="wrap")))
    phase_ms = 2 * period * phase / bins
    actual_bpm = 30000 / period
    beat_ms = 60000 / plan["bpm"]
    delta = (phase_ms - plan.get("offset_ms", 0) + beat_ms / 2) % beat_ms - beat_ms / 2
    drift = 1000 * len(x) / SR * (plan["bpm"] / actual_bpm - 1)
    warnings = []
    if ac[base] < 0.22:
        warnings.append("Weak pulse. Verify beat placement manually.")
    if abs(drift) > 1000 / FPS:
        warnings.append(f"Tempo mismatch. Estimated drift {drift:+.1f} ms over the cut.")
    if abs(delta) > 500 / FPS:
        warnings.append(f"Phase differs from the plan by {delta:+.1f} ms.")
    return dict(
        bpm=round(actual_bpm, 3),
        offset_ms=round(phase_ms, 2),
        phase_error_ms=round(delta, 2),
        drift_ms=round(drift, 2),
        autocorrelation=round(float(ac[base]), 3),
    ), warnings


def foley(plan):
    n = plan["frames"] * SPF
    fx = np.zeros((n, 2))
    duck = np.zeros(n)
    for e in plan["events"]:
        name = e["sound"]
        if not name:
            continue
        anchor = e["frame"] * SPF  # The plan already contains the phase offset.
        rng = np.random.default_rng([1987, e["frame"], list(DUCK).index(name)])
        pan = rng.uniform(-0.18, 0.18)
        lo, hi = max(0, anchor - 4800), min(n, anchor + 14400)
        t = (np.arange(lo, hi) - anchor) / SR
        depth = DUCK[name] * np.exp(-0.5 * (t / np.where(t < 0, 0.019, 0.063)) ** 2)
        duck[lo:hi] = np.maximum(duck[lo:hi], depth)

        def put(wave, peak, pos=0, shift=0):
            j = anchor + shift
            a, b = max(0, j), min(n, j + len(wave))
            if b <= a:
                return
            stereo = np.stack((wave * np.sqrt(1 - pos), wave * np.sqrt(1 + pos)), axis=1)
            fx[a:b] += (unit(stereo) * db(peak))[a - j : b - j]

        def switch(size, peak, delay=0):
            t = np.arange(round(0.12 * size * SR)) / (size * SR)
            x = np.zeros_like(t)
            for low, high, decay in [(330, 860, 0.016), (1100, 1780, 0.009), (2750, 7370, 0.004)]:
                x += grain(rng, len(t), low / size, high / size) * np.exp(-t / decay)
            put(x * (1 - np.exp(-t / 0.00045)), peak, pan, round(delay * SR))

        if name in ("click", "key", "tick", "hit", "notify", "end"):
            size, peak = {
                "click": (1.12, -10),
                "key": (rng.uniform(0.87, 1.07), -15),
                "tick": (0.78, -17),
                "hit": (1.62, -12),
                "notify": (0.92, -13),
                "end": (1.45, -20),
            }[name]
            switch(size, peak)
            if name in ("click", "key"):
                switch(size * 0.8, peak - 6, 0.077 if name == "click" else rng.uniform(0.043, 0.066))

        if name in ("whoosh", "reveal", "end"):
            lead, tail, peak = {
                "whoosh": (0.4, 0.30, -16),
                "reveal": (0.25, 0.47, -19),
                "end": (0.65, 0.48, -23),
            }[name]
            pre = round(lead * SR)
            t = np.arange(-pre, round(tail * SR)) / SR
            u = t / np.where(t < 0, lead, tail)
            env = np.cos(np.pi * u / 2).clip(0, 1) ** 3
            pos = rng.choice([-0.65, 0.65]) * np.tanh(u * 2.7)
            for low, high, gain, power in [(85, 310, 0, 1), (380, 1820, -4, 1.5), (1900, 8400, -10, 3)]:
                put(grain(rng, len(t), low, high) * env**power, peak + gain, pos, -pre)
            if name == "whoosh":
                # A brief close pass inside the target frame. The broad wind
                # underneath still spans both sides of the cut.
                near = np.arange(-SPF, 2 * SPF) / SR
                crest = np.exp(-0.5 * ((near - 0.015) / 0.011) ** 2)
                put(grain(rng, len(near), 250, 1550) * crest, -12, 0, -SPF)

        if name in ("notify", "reveal", "end"):
            size, peak = {"notify": (0.52, -21), "reveal": (0.94, -18), "end": (1.54, -21)}[name]
            t = np.arange(round(1.15 * size * SR)) / SR
            for side in (-1, 1):
                x = np.zeros_like(t)
                for freq, amp, decay in [
                    (1319, 1, 0.16),
                    (2137, 0.73, 0.11),
                    (3190, 0.42, 0.09),
                    (4826, 0.21, 0.06),
                ]:
                    freq *= rng.uniform(0.996, 1.004)
                    x += amp * np.sin(2 * np.pi * freq * t) * np.exp(-t / (decay * size))
                put(x * (1 - np.exp(-t / 0.002)), peak - 4, 0.75 * side, 384 if side > 0 else 0)

    wet = np.zeros_like(fx)
    for ms, gain in [(11, -21), (24, -24), (37, -26), (57, -29), (91, -35)]:
        k = SR * ms // 1000
        wet[k:] += fx[:-k, ::-1] * db(gain)
    return fx + wet, duck


def master(x, *, fx_only=False):
    """Gain-match, then apply linked 4x peak detection with 6 ms lookahead."""
    # Isolated clicks have a larger crest factor than a continuous music bed.
    # Drive the limiter harder for those cues while reserving room for AAC overshoot.
    drive, ceiling = (-10.5, -3.4) if fx_only else (-15.8, -1.85)
    x *= db(drive - measure(x)[0])
    peaks = np.zeros(math.ceil(len(x) / 48))
    for channel in x.T:
        y = abs(signal.resample_poly(channel, 4, 1))
        peaks = np.maximum(peaks, np.maximum.reduceat(y, np.arange(0, len(y), 192)))
    reduction = np.minimum(1, db(ceiling) / np.maximum(peaks, 1e-12))
    gain = ndimage.uniform_filter1d(ndimage.minimum_filter1d(reduction, 13), 9)
    x *= np.interp((np.arange(len(x)) + 0.5) / 48 - 0.5, np.arange(len(peaks)), gain)[:, None]
    if not np.isfinite(x).all() or abs(x).max() >= 0.999:
        raise ValueError("Unsafe output peak")
    pcm = np.rint(x * 32767).astype(np.int16)
    i, tp, lra = measure(pcm.astype(float) / 32768)
    # Few-shot object films can sustain longer transients than a UI edit.
    # Correct after limiting and re-measure the quantized delivery signal.
    if fx_only and i > -15.1:
        pcm = np.rint(x * db(-15.9 - i) * 32767).astype(np.int16)
        i, tp, lra = measure(pcm.astype(float) / 32768)
    if not -17.5 <= i <= -14.5 or tp > -1.45:
        raise ValueError(f"Check input dynamics. Master measured {i} LUFS, {tp} dBTP")
    return pcm, dict(lufs_i=i, dBTP=tp, lra=lra)


def render(plan, music, out, fx_db=0.0, strict_sync=False):
    validate(plan)
    music, out = Path(music) if music else None, Path(out)
    if not -40 <= fx_db <= 6:
        raise ValueError("--fx-db must be between -40 and 6")
    if out.suffix.lower() != ".wav" or (music and out.resolve() == music.resolve()) or out.exists():
        raise ValueError("Use a different output WAV path")
    n = plan["frames"] * SPF
    if not music:
        fx, _ = foley(plan)
        fx[-960:] *= np.linspace(1, 0, 960)[:, None]
        # Allow pauses between isolated cues. Do not fill them with invented music.
        pcm, levels = master(fx, fx_only=True)
        out.parent.mkdir(parents=True, exist_ok=True)
        wavfile.write(out, SR, pcm)
        return dict(
            seconds=n / SR,
            sample_frames=n,
            rate_hz=SR,
            channels=2,
            **levels,
            music_seconds=0,
            music=None,
            warnings=[],
            cue_count=len(plan["events"]),
            sha256=hashlib.sha256(out.read_bytes()).hexdigest(),
        )
    bed, duration = read_music(music, n)
    beats, warnings = pulse(bed, plan)
    if strict_sync and warnings:
        raise ValueError(" ".join(warnings))
    fx, duck = foley(plan)
    # Align the new bed with the example level before layering the contact effects.
    bed *= db(-17.1 - measure(bed)[0] - duck)[:, None]
    fade = round(min(0.95, 90 / plan["bpm"]) * SR)
    bed[-fade:] *= np.cos(np.linspace(0, np.pi / 2, fade))[:, None] ** 2
    bed += db(fx_db) * fx
    bed[:96] *= np.linspace(0, 1, 96)[:, None]
    bed[-960:] *= np.linspace(1, 0, 960)[:, None]
    pcm, levels = master(bed)
    out.parent.mkdir(parents=True, exist_ok=True)
    wavfile.write(out, SR, pcm)
    return dict(
        seconds=n / SR,
        sample_frames=n,
        rate_hz=SR,
        channels=2,
        **levels,
        music_seconds=duration,
        music=beats,
        warnings=warnings,
        cue_count=sum(bool(e["sound"]) for e in plan["events"]),
        sha256=hashlib.sha256(out.read_bytes()).hexdigest(),
    )


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--plan", required=True, type=Path)
    ap.add_argument("--music", type=Path, default=MUSIC)
    ap.add_argument("--out", required=True, type=Path)
    ap.add_argument("--fx-db", type=float, default=0.0)
    ap.add_argument("--strict-sync", action="store_true")
    args = ap.parse_args()
    try:
        if args.plan.resolve() == args.out.resolve():
            raise ValueError("Cannot overwrite plan")
        plan = json.loads(args.plan.read_text(encoding="utf-8"))
        result = render(plan, args.music, args.out, args.fx_db, args.strict_sync)
    except (ValueError, OSError, subprocess.CalledProcessError) as exc:
        ap.error(str(exc))
    for message in result["warnings"]:
        print("Warning:", message, file=sys.stderr)
    print(json.dumps(result))


if __name__ == "__main__":
    main()
