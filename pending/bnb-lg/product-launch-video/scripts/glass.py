"""Optional CPU glass effect. Only build the reviewed, bundled C++17 source."""

from hashlib import sha256
from pathlib import Path
import ctypes as ct, subprocess, tempfile, functools, os, sys
import numpy as np
from private_output import private_directory

SOURCE_SHA256 = "7e061d0f464cc2c162b97fb283705a7addd1798709715f0b03af9374d231f17c"


def system_compiler():
    approved = {"linux": "/usr/bin/g++", "darwin": "/usr/bin/clang++"}.get(sys.platform)
    if not approved:
        raise RuntimeError("Native glass requires Linux or macOS. Choose art=signal instead.")
    target = Path(approved).resolve()
    if target.parent != Path("/usr/bin") or not target.is_file() or not os.access(target, os.X_OK):
        raise RuntimeError(f"Expected a system compiler at {approved}. Choose art=signal instead.")
    system_owner = Path("/").stat().st_uid  # Also works under a root-mapped container.
    for entry in (target, *target.parents):
        info = entry.stat()
        if info.st_uid != system_owner or info.st_mode & 0o022:
            raise RuntimeError("Unsafe system compiler or directory permissions")
    return str(target)


@functools.lru_cache(maxsize=1, typed=True)
def library(*, allow_native_glass=False):
    if allow_native_glass is not True:
        raise ValueError("The orbit artwork requires explicit --allow-native-glass")
    source = Path(__file__).resolve().with_name("optic.cpp").read_bytes()
    if sha256(source).hexdigest() != SOURCE_SHA256:
        raise ValueError("Unexpected optic.cpp. Check the installation or use art=signal.")
    compiler = system_compiler()
    with tempfile.TemporaryDirectory(dir="/tmp", prefix="plv-glass-") as d:
        dest = str(private_directory(d, create=False, exist_ok=True) / "optic.so")
        subprocess.run(
            [
                compiler,
                "-std=c++17",
                "-O3",
                "-ffast-math",
                "-fPIC",
                "-dynamiclib" if sys.platform == "darwin" else "-shared",
                "-x",
                "c++",
                "-",
                "-o",
                dest,
            ],
            input=source,
            cwd=d,
            env={"PATH": "/usr/bin:/bin", "LC_ALL": "C", "TMPDIR": d, "HOME": d},
            timeout=90,
            check=True,
        )
        func = ct.CDLL(dest).optic
    func.argtypes = [ct.c_void_p] + [ct.c_int] * 3 + [ct.c_float] * 7 + [ct.c_int]
    func.restype = None
    return func


def glass(w, h, time, x, y, r, tilt, rot, spin, aa=1, color=0xFF0021, *, allow_native_glass=False):
    if not (1 <= w <= 1920 and 1 <= h <= 1080 and aa in (1, 2) and r > 0):
        raise ValueError("Invalid glass dimensions")
    a = np.empty((h, w, 4), np.uint8)
    draw = library(allow_native_glass=allow_native_glass)
    draw(a.ctypes.data, w, h, aa, time, x, y, r, tilt, rot, spin, color)
    return a
