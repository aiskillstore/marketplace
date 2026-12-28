"""CPU-only optical title element for the sample. Requires a C++17 compiler."""

from pathlib import Path
import ctypes as ct, subprocess, tempfile, functools, os
import numpy as np


@functools.lru_cache(None)
def library():
    with tempfile.TemporaryDirectory() as d:
        dest = str(Path(d) / "optic.so")
        subprocess.run(
            [
                os.environ.get("CXX", "c++"),
                "-std=c++17",
                "-O3",
                "-ffast-math",
                "-fPIC",
                "-shared",
                str(Path(__file__).with_name("optic.cpp")),
                "-o",
                dest,
            ],
            check=True,
        )
        func = ct.CDLL(dest).optic
    func.argtypes = [ct.c_void_p] + [ct.c_int] * 3 + [ct.c_float] * 7 + [ct.c_int]
    func.restype = None
    return func


def glass(w, h, time, x, y, r, tilt, rot, spin, aa=1, color=0xFF0021):
    if not (1 <= w <= 1920 and 1 <= h <= 1080 and aa in (1, 2) and r > 0):
        raise ValueError("Invalid glass dimensions")
    a = np.empty((h, w, 4), np.uint8)
    library()(a.ctypes.data, w, h, aa, time, x, y, r, tilt, rot, spin, color)
    return a
