"""Check every exported frame and the embedded PDF without displaying patient data."""
import argparse
import base64
import json
from pathlib import Path
import re
import sys
import zlib


def verify(folder):
    pdf = (folder / "Forma-MRI.pdf").read_bytes()
    if not (pdf.startswith(b"%PDF-") and pdf.rstrip().endswith(b"%%EOF")):
        raise ValueError("Malformed PDF")
    count = 0
    data = None
    matched = False
    expected = set()
    with (folder / "index.html").open("rb") as html:
        for line in html:
            if line.startswith(b'<script type="application/json" id="data">'):
                data = json.loads(line.split(b">", 1)[1].split(b"<", 1)[0])
                for k, s in data["series"].items():
                    expected.update((k, i) for i in range(1, s["count"] + 1))
            elif line.startswith(b'<script type="application/octet-stream"'):
                m = re.fullmatch(rb'<script type="application/octet-stream" id="s(\d+)-(\d+)">([^<]+)</script>', line.strip())
                k, i = m[1].decode(), int(m[2])
                meta = data["series"][k]
                expected.remove((k, i))
                pixels = zlib.decompress(base64.b64decode(m[3], validate=True))
                if len(pixels) != 2 * meta["rows"] * meta["cols"]:
                    raise ValueError("Bad pixel size")
                count += 1
            elif line.startswith(b'<script type="application/pdf" id="documentPDF">'):
                matched = base64.b64decode(line.split(b">", 1)[1].split(b"<", 1)[0], validate=True) == pdf
    if not count or expected or not matched:
        raise ValueError("Missing frames or PDF mismatch")
    return len(data["series"]), count


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    try:
        series, frames = verify(parser.parse_args().folder)
    except Exception:
        sys.exit("Verification failed. Check output files, frame data and embedded PDF.")
    print(f"Verified {series} series, {frames} frames and identical PDF.")
