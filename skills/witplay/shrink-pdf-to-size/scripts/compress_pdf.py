#!/usr/bin/env python3
"""Shrink a PDF to a hard byte limit, offline, in two passes.

Why two passes: attachment caps (100 KB, 2 MB) are a hard stop, and a vector PDF
does not lose bytes when you only lower image DPI. Pass 1 rewrites with
Ghostscript and keeps text selectable. Pass 2 rasters pages to JPEG with PyMuPDF:
text stops being selectable, but the byte target becomes reachable.

Why a probe: rasterising every page at every setting is minutes of wasted work,
so one page is rendered per setting to predict the whole file, then only the
best predicted candidate is run for real.

Usage:
  python3 compress_pdf.py in.pdf --target-kb 100 --out out.pdf [--prefer balanced|text|size] [--json]

Exit codes: 0 = under target, 2 = target unreachable, 3 = bad input, 4 = missing dependency.
"""
import argparse, json, os, shutil, subprocess, sys, tempfile

DPI_STEPS = [300, 220, 160, 120, 96, 72, 60]
QUALITY_STEPS = [85, 75, 65, 55, 45, 35]

GS_BASE = [
    "gs", "-q", "-dNOPAUSE", "-dBATCH", "-dSAFER", "-sDEVICE=pdfwrite",
    "-dCompatibilityLevel=1.7", "-dEmbedAllFonts=true", "-dSubsetFonts=true",
    "-dAutoRotatePages=/None", "-dDetectDuplicateImages=true",
]


def gs_pass(src, dst, dpi, quality):
    cmd = list(GS_BASE) + [
        "-dColorImageResolution=%d" % dpi,
        "-dGrayImageResolution=%d" % dpi,
        "-dMonoImageResolution=%d" % max(dpi, 300),
        "-dDownsampleColorImages=true", "-dDownsampleGrayImages=true",
        "-dJPEGQ=%d" % quality, "-sOutputFile=%s" % dst, src,
    ]
    p = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    return p.returncode == 0 and os.path.exists(dst)


def pymupdf():
    try:
        import pymupdf
        return pymupdf
    except ImportError:
        import fitz
        return fitz


def render_jpeg(page, fitz, dpi, quality):
    pix = page.get_pixmap(dpi=dpi, colorspace=fitz.csRGB, alpha=False)
    return pix.tobytes("jpeg", jpg_quality=quality)


def raster_pass(src, dst, dpi, quality):
    """Render every page to JPEG and rebuild the PDF; text is no longer selectable."""
    fitz = pymupdf()
    doc = fitz.open(src)
    out = fitz.open()
    try:
        for page in doc:
            jpg = render_jpeg(page, fitz, dpi, quality)
            rect = page.rect
            new = out.new_page(width=rect.width, height=rect.height)
            new.insert_image(rect, stream=jpg)
        out.save(dst, garbage=4, deflate=True)
    finally:
        out.close()
        doc.close()
    return True


def raster_pick(src, target, workdir):
    """Probe one page per setting, then run the best predicted fit for real."""
    fitz = pymupdf()
    doc = fitz.open(src)
    try:
        pages = doc.page_count
        probe_page = doc[min(1, pages - 1)]
        cands = []
        # Probing a 95-page deck at 300 dpi costs minutes; long docs get a short grid.
        dpi_grid, q_grid = (DPI_STEPS, QUALITY_STEPS)
        if pages > 30:
            dpi_grid, q_grid = [96, 72, 60], [55, 45, 35]
        for dpi in dpi_grid:
            for q in q_grid:
                try:
                    per_page = len(render_jpeg(probe_page, fitz, dpi, q))
                except Exception:
                    continue
                est = int(per_page * pages * 1.04)
                cands.append((dpi, q, est))
    finally:
        doc.close()
    # best visual quality first: higher dpi, then higher JPEG quality
    cands.sort(key=lambda c: (c[2] > target, -c[0], -c[1]))
    for dpi, q, est in cands:
        tmp = os.path.join(workdir, "raster_%d_%d.pdf" % (dpi, q))
        try:
            raster_pass(src, tmp, dpi, q)
        except Exception:
            continue
        if os.path.getsize(tmp) <= target:
            return tmp, os.path.getsize(tmp), dpi, q
    return None


GS_LADDER = [(220, 75), (160, 55), (120, 45), (96, 40), (72, 35), (60, 30)]


def gs_pick(src, target, workdir):
    # Ghostscript only helps image-heavy PDFs; six rungs is enough to find out.
    for dpi, q in GS_LADDER:
        tmp = os.path.join(workdir, "gs_%d_%d.pdf" % (dpi, q))
        if not gs_pass(src, tmp, dpi, q):
            continue
        if os.path.getsize(tmp) <= target:
            return tmp, os.path.getsize(tmp), dpi, q
    return None


def main():
    a = argparse.ArgumentParser(description="Compress a PDF under a target size, offline.")
    a.add_argument("input")
    a.add_argument("--out")
    a.add_argument("--target-kb", type=float, default=100.0)
    a.add_argument("--prefer", choices=["text", "balanced", "size"], default="balanced",
                   help="text: Ghostscript only; size: rasterise first; balanced: Ghostscript then rasterise")
    a.add_argument("--json", action="store_true")
    args = a.parse_args()

    src = os.path.abspath(args.input)
    if not os.path.isfile(src) or not src.lower().endswith(".pdf"):
        print("input must be an existing .pdf", file=sys.stderr)
        sys.exit(3)
    if not shutil.which("gs"):
        print("ghostscript (gs) not found", file=sys.stderr)
        sys.exit(4)

    target = int(args.target_kb * 1024)
    out = args.out or (os.path.splitext(src)[0] + ".shrunk.pdf")
    before = os.path.getsize(src)

    steps = [("gs", gs_pick)]
    if args.prefer != "text":
        steps = [("raster", raster_pick)]
        if args.prefer == "balanced":
            steps = [("gs", gs_pick), ("raster", raster_pick)]

    hit = strategy = None
    with tempfile.TemporaryDirectory() as td:
        for name, pick in steps:
            hit = pick(src, target, td)
            if hit:
                strategy = name
                break
        if not hit:
            res = {"ok": False, "reason": "target unreachable", "before_bytes": before,
                   "target_bytes": target}
            print(json.dumps(res) if args.json else "could not reach %d bytes" % target)
            sys.exit(2)
        tmp, after, dpi, q = hit
        shutil.move(tmp, out)

    res = {"ok": True, "output": out, "strategy": strategy, "before_bytes": before,
           "after_bytes": os.path.getsize(out), "target_bytes": target, "dpi": dpi,
           "jpeg_quality": q,
           "reduction_pct": round(100.0 * (1 - os.path.getsize(out) / before), 1) if before else 0.0}
    print(json.dumps(res) if args.json else
          "%s -> %s (%d -> %d bytes, %s, dpi %d, q%d)" %
          (src, out, before, res["after_bytes"], strategy, dpi, q))


if __name__ == "__main__":
    main()
