"""Build a self-contained HTML viewer and its illustrated PDF, offline."""
import argparse
import base64
import json
from pathlib import Path
import sys
import tempfile
import zlib

import numpy as np

from report import write_pdf
from study import InvalidStudy, MAX_PIXELS, decode, display, load

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
FONTS = ASSETS / "fonts"
PDF = "Forma-MRI.pdf"


def b64(buf):
    return base64.b64encode(buf).decode("ascii")


def label(value, limit=60):
    if (not isinstance(value, str) or not value.strip() or len(value) > limit
            or not value.isprintable()):
        raise InvalidStudy(f"Use plain nonempty text up to {limit} characters.")
    return value.strip()


def read_notes(path, series):
    if not path:
        return []
    raw = json.loads(path.read_text(encoding="utf-8-sig"))
    if not isinstance(raw, list) or len(raw) > 60:
        raise InvalidStudy("Notes must be a JSON list of up to 60 entries.")
    notes = []
    for entry in raw:
        k, n = entry["series"], entry["frame"]
        meta = series.get(str(k))
        if (type(k) is not int or not meta or type(n) is not int
                or not 1 <= n <= meta["count"]):
            raise InvalidStudy("Note references a missing series or slice.")
        note = dict(title=label(entry["title"]), text=label(entry["text"], 360), series=k, frame=n)
        if any(i in entry for i in ("x", "y", "r")):
            x, y, r = (entry.get(i) for i in ("x", "y", "r"))
            if not (all(type(v) in (float, int) for v in (x, y, r))
                    and 0 <= x < meta["cols"] and 0 <= y < meta["rows"]
                    and 0 < r <= max(meta["cols"], meta["rows"])):
                raise InvalidStudy("Circle requires x, y and a positive radius r in image pixels.")
            note.update(x=x, y=y, r=r)
        notes.append(note)
    return notes


def read_surfaces(path):
    if not path:
        return {}
    raw = json.loads(path.read_text(encoding="utf-8-sig"))
    if not isinstance(raw, list) or not 1 <= len(raw) <= 32:
        raise InvalidStudy("Provide 1 to 32 surface records.")
    result = {}
    for j, part in enumerate(raw):
        verts = np.frombuffer(base64.b64decode(part["p"], validate=True), "<f4").reshape(-1, 3)
        faces = np.frombuffer(base64.b64decode(part["i"], validate=True), "<u2").reshape(-1, 3)
        shade = np.frombuffer(base64.b64decode(part["a"], validate=True), "u1")
        pos = np.asarray(part["point"], dtype=float)
        kind = part["kind"]
        if not (3 <= len(verts) <= 65535 and len(shade) == len(verts)
                and 0 < len(faces) <= 160000 and faces.max() < len(verts)
                and type(kind) is int and kind in range(4) and pos.shape == (3,)
                and np.max(np.abs(verts)) < 500 and np.max(np.abs(pos)) < 500):
            raise InvalidStudy("Invalid surface. Check vertices, indices, shading and anchor.")
        result[f"part{j}"] = dict(title=label(part["title"]), kind=kind, point=pos.tolist(),
                                  p=b64(verts), i=b64(faces), a=b64(shade))
    return result


def write_html(path, data, arrays, pdf):
    viewer = ROOT / "viewer"
    fonts = []
    for family, start in (("Onest", 100), ("Unbounded", 200)):
        font = b64((FONTS / (family + ".woff2")).read_bytes())
        fonts.append(f"@font-face{{font-family:{family};font-weight:{start} 900;"
                     f"font-display:swap;src:url(data:font/woff2;base64,{font}) format('woff2')}}")
    css = "".join(fonts) + "\n".join(f.read_text("utf-8") for f in sorted(viewer.glob("*.css")))
    template = (viewer / "index.html").read_text("utf-8").replace("/*STYLES*/", css)
    licenses = "\n".join(p.read_text("utf-8") for p in
                         [ASSETS / "third-party.txt", *sorted(FONTS.glob("*-OFL.txt"))])
    js = (ASSETS / "viewer.js").read_text("utf-8").replace("</script", r"<\/script")
    payload = json.dumps(data, ensure_ascii=True, separators=(",", ":"), allow_nan=False)
    payload = payload.replace("<", r"\u003c").replace(">", r"\u003e").replace("&", r"\u0026")
    with path.open("w", encoding="utf-8", newline="\n") as out:
        out.write(template.replace('lang="en"', f'lang="{data["lang"]}"'))
        out.write(f'<script type="text/plain" id="licenses">{licenses}</script>\n')
        out.write(f'<script type="application/json" id="data">{payload}</script>\n')
        for k, volume in arrays.items():
            for n, frame in enumerate(volume, 1):
                encoded = b64(zlib.compress(frame.astype("<u2", copy=False).tobytes(), level=4))
                out.write(f'<script type="application/octet-stream" id="s{k}-{n}">{encoded}</script>\n')
        out.write(f'<script type="application/pdf" id="documentPDF">{b64(pdf.read_bytes())}</script>\n')
        out.write(f"<script>{js}</script></body></html>\n")


def export(out, data, arrays):
    def frame(k, n):
        return display(arrays[str(k)][n - 1], data["series"][str(k)])

    out.mkdir(parents=True, exist_ok=True)
    names = (PDF, "index.html")
    if any((out / name).exists() or (out / name).is_symlink() for name in names):
        raise InvalidStudy("Output already exists. Choose a new --out directory.")
    with tempfile.TemporaryDirectory(dir=out) as tmp:
        tmp = Path(tmp)
        write_pdf(tmp / PDF, data, frame)
        write_html(tmp / "index.html", data, arrays, tmp / PDF)
        for name in names:
            (tmp / name).replace(out / name)


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path, help="Local ZIP, directory or DICOM Part 10 file")
    parser.add_argument("--lang", choices=["en", "ru"], default="en")
    parser.add_argument("--title", help="Short study title without personal identifiers")
    parser.add_argument("--list", action="store_true", help="List numbered series without exporting")
    parser.add_argument("--series", type=int, nargs="+", help="Include these Forma series numbers")
    parser.add_argument("--notes", type=Path, help="JSON with notes linked to frames")
    mesh = parser.add_mutually_exclusive_group()
    mesh.add_argument("--surfaces", type=Path, help="Prepared educational surfaces in JSON")
    mesh.add_argument("--contours", type=Path, help="Local polygons on regular slices, see references")
    parser.add_argument("--out", type=Path, help="Private output folder")
    args = parser.parse_args()
    if not args.list and not args.out:
        parser.error("Pass --out or --list.")
    groups, skipped = load(args.input, args.lang)
    if skipped:
        print(f"Skipped non-MR, non-DICOM or duplicate items: {skipped}")
    if args.series:
        groups = {k: v for k, v in groups.items() if int(k) in args.series}
        if len(groups) != len(set(args.series)):
            raise InvalidStudy("Unknown series number. Run --list first.")
    total = 0
    for key, (meta, _) in groups.items():
        total += meta["rows"] * meta["cols"] * meta["count"]
        print(key, meta["name"], meta["plane"], meta["count"], "slices",
              f'{meta["cols"]}x{meta["rows"]}', "regular" if meta["geometry"] else "index only")
    if args.list:
        return
    if total > MAX_PIXELS:
        raise InvalidStudy("Selected study is too large. Use --series to select fewer frames.")
    series = {k: meta for k, (meta, _) in groups.items()}
    objects = read_surfaces(args.surfaces)
    if args.contours:
        from contours import reconstruct
        objects = reconstruct(args.contours, series)
    data = dict(lang=args.lang, title=label(args.title if args.title is not None else
                                           ("МРТ" if args.lang == "ru" else "MRI study")),
                series=series, notes=read_notes(args.notes, series), objects=objects)
    arrays = {k: decode(meta, items) for k, (meta, items) in groups.items()}
    export(args.out, data, arrays)
    print("Created index.html and Forma-MRI.pdf. Both contain sensitive medical images.")
    print("Educational only. Accuracy is not guaranteed. Consult a radiologist.")


if __name__ == "__main__":
    try:
        main()
    except InvalidStudy as exc:
        sys.exit(f"Forma: {exc}")
    except Exception as exc:
        # Keep file paths, DICOM fields and third-party exception contents off the console.
        sys.exit(f"Forma: {type(exc).__name__}. Check input format, dependencies and write access.")
