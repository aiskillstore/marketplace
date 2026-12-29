"""Shared audio utilities."""

import json, subprocess
import numpy as np
from scipy import signal

SR = 48000


def db(level):
    return 10 ** (level / 20)


def unit(x):
    return x / max(1.0e-12, abs(x).max())


def grain(rng, n, low, high):
    """Band-limited contact or air texture."""
    sos = signal.butter(2, (low, high), "bandpass", fs=SR, output="sos")
    return unit(signal.sosfilt(sos, rng.standard_normal(n + 1024))[1024:])


def measure(x):
    """Measure integrated LUFS and dBTP. The meter's processed audio is discarded."""
    cmd = [
        "ffmpeg",
        "-hide_banner",
        "-nostats",
        "-f",
        "f32le",
        "-ar",
        str(SR),
        "-ac",
        "2",
        "-i",
        "pipe:0",
        "-af",
        "loudnorm=print_format=json",
        "-f",
        "null",
        "-",
    ]
    p = subprocess.run(
        cmd,
        input=x.astype("<f4").tobytes(),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
        check=True,
    )
    log = p.stderr.decode("utf-8", "replace")
    info = json.loads(log[log.rfind("{") : log.rfind("}") + 1])
    result = [float(info[k]) for k in ("input_i", "input_tp", "input_lra")]
    if not np.isfinite(result).all():
        raise ValueError("Inaudible or invalid music input")
    return result
