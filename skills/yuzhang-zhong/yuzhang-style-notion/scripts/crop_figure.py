#!/usr/bin/env python3
"""Crop one figure (with its caption) out of a paper PDF as a PNG.

Optional helper for the visual-execution step; the skill itself has no
runtime dependencies. Requires PyMuPDF (`pip install pymupdf`).

    python3 -I crop_figure.py paper.pdf "Figure 2" out.png
    python3 -I crop_figure.py paper.pdf "Fig. 3" out.png --page 4
    python3 -I crop_figure.py paper.pdf "Table 1" out.png --caption-above
    python3 -I crop_figure.py paper.pdf - out.png --page 4 --clip 30,447,565,727

The crop is a first guess. Open every PNG and check it: the whole figure,
axes and legend present, the caption not cut off, no running header or body
text. If it is wrong, rerun with --clip (PDF points; the script prints the
clip it used, so adjust from there).
"""
import argparse
import re
import sys

import pymupdf

BODY_CHARS = 200   # a text block longer than this is treated as body prose
GAP = 4            # points between caption blocks that still count as one caption
CAPTION_START = re.compile(r"(Figure|Fig\.|Table)\s*\d+\s*[:.|]", re.I)  # the start of another caption


def label_pattern(label):
    # "Figure 2" also matches "Fig. 2", "FIGURE 2", "Figure 2:", "Figure 2." and "Figure 2 |"
    m = re.match(r"\s*(fig(?:ure)?\.?|table)\s*(\S+)", label, re.I)
    if not m:
        sys.exit(f"cannot parse label {label!r}; use e.g. 'Figure 2', 'Fig. 3' or 'Table 1'")
    kind, num = m.groups()
    kind_re = r"tab(?:le)?\.?" if kind.lower().startswith("tab") else r"fig(?:ure)?\.?"
    head = r"^\s*" + kind_re + r"\s*" + re.escape(num.rstrip(".:"))
    strong = re.compile(head + r"\s*[:.|]", re.I)        # a real caption
    weak = re.compile(head + r"\s+[A-Z(]", re.I)          # caption without punctuation
    return strong, weak


def find_caption(doc, label, page_no):
    strong, weak = label_pattern(label)
    pages = [doc[page_no - 1]] if page_no else list(doc)
    for pat in (strong, weak):
        for page in pages:
            for b in page.get_text("blocks"):
                if b[6] == 0 and pat.match(b[4]):
                    return page, b
    return None, None


def column_span(page, cap):
    """Full width unless the caption and the artwork above it both stay in one column."""
    W = page.rect.width
    full = (25, W - 25)
    x0, x1 = cap[0], cap[2]
    if x1 - x0 > 0.55 * W or (x0 < W / 2 - 20 and x1 > W / 2 + 20):   # wide or centred caption
        return full
    art = [pymupdf.Rect(i["bbox"]) for i in page.get_image_info()]
    art += [d["rect"] for d in page.get_drawings()]
    if any(cap[1] - 120 <= r.y1 <= cap[1] + 2 and r.height > 5
           and r.x0 < W / 2 - 20 and r.x1 > W / 2 + 20 for r in art):
        return full                                      # a figure that crosses the gutter
    return (25, W / 2 + 5) if x1 <= W / 2 + 10 else (W / 2 - 5, W - 25)


def crop(page, cap, caption_above, top_min):
    blocks = [b for b in page.get_text("blocks") if b[6] == 0]
    cx0, cx1 = column_span(page, cap)
    in_col = lambda r: r[2] > cx0 and r[0] < cx1

    # extend the caption over blocks that continue it directly below
    cap_bot = cap[3]
    for b in sorted(blocks, key=lambda b: b[1]):
        if in_col(b) and cap_bot - 1 < b[1] < cap_bot + GAP and len(b[4].strip()) < 600:
            cap_bot = max(cap_bot, b[3])

    body = [b for b in blocks if in_col(b) and len(b[4].strip()) > BODY_CHARS and b is not cap]
    if caption_above:
        # a table: caption on top, content until the next body paragraph or the next caption
        below = [b[1] for b in body if b[1] > cap_bot + 2]
        below += [b[1] for b in blocks if in_col(b) and b[1] > cap_bot + 2 and CAPTION_START.match(b[4].strip())]
        top, bot = cap[1], (min(below) - 2 if below else page.rect.height - 40)
        # most tables end with a full-width rule: stop there so a figure beside the next caption stays out
        rules = [d["rect"] for d in page.get_drawings()]
        rules = [r for r in rules if r.height < 2 and r.width > 0.3 * (cx1 - cx0) and in_col(r) and cap_bot < r.y0 < bot]
        if rules:
            last = max(rules, key=lambda r: r.y1)
            over = lambda b: b[2] > last.x0 and b[0] < last.x1
            # only a closing rule: no row starts right under it and no text block straddles it
            rows_below = any(in_col(b) and over(b) and last.y1 - 1 <= b[1] <= last.y1 + 5 for b in blocks)
            straddles = any(in_col(b) and over(b) and b[1] < last.y0 - 1 and b[3] > last.y1 + 1 for b in blocks)
            if not rows_below and not straddles:
                bot = last.y1 + 2
    else:
        above_body = [b[3] for b in body if b[3] <= cap[1] - 2]
        top = max(above_body, default=top_min)
        # tighten to the drawings and images that sit between that prose and the caption
        art = [pymupdf.Rect(i["bbox"]) for i in page.get_image_info()]
        art += [d["rect"] for d in page.get_drawings()]
        art = [r for r in art if in_col(r) and r.y0 >= top - 2 and r.y1 <= cap[1] + 2 and r.height > 1]
        if art:
            top = min(r.y0 for r in art) - 4
        bot = cap_bot
    top = max(top, top_min)
    # trim side margins to the text and art inside the crop, ignoring a side stamp such as arXiv's
    # (a tall, narrow text block in the page margin); artwork that reaches the margin is kept
    stamp = lambda b: b[2] < 45 or (b[2] - b[0] < 40 and b[3] - b[1] > 4 * (b[2] - b[0]) and b[0] < 45)
    art = [pymupdf.Rect(i["bbox"]) for i in page.get_image_info()] + [d["rect"] for d in page.get_drawings()]
    xs = [(b[0], b[2]) for b in blocks if in_col(b) and b[1] < bot and b[3] > top and not stamp(b)]
    page_box = page.rect + (-1, -1, 1, 1)                # art spilling off the page is a clip or background
    xs += [(r.x0, r.x1) for r in art if in_col(r) and r.y0 < bot and r.y1 > top and r.width > 2 and r in page_box]
    if xs:
        cx0, cx1 = max(cx0, min(x for x, _ in xs) - 6), min(cx1, max(x for _, x in xs) + 6)
    return pymupdf.Rect(cx0, top, cx1, bot + 3)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("pdf")
    ap.add_argument("label", help="'Figure 2', 'Fig. 3', 'Table 1', or '-' with --page and --clip")
    ap.add_argument("out", help="output PNG path")
    ap.add_argument("--page", type=int, help="1-based page to search (or to crop with --clip)")
    ap.add_argument("--clip", help="manual crop x0,y0,x1,y1 in PDF points; skips caption detection")
    ap.add_argument("--caption-above", action="store_true", help="caption sits above the content (tables)")
    ap.add_argument("--top-min", type=float, default=50, help="never start above this y (running headers)")
    ap.add_argument("--dpi", type=int, default=200)
    a = ap.parse_args()

    doc = pymupdf.open(a.pdf)
    if a.clip:
        if not a.page:
            sys.exit("--clip needs --page")
        page = doc[a.page - 1]
        rect = pymupdf.Rect(*[float(v) for v in a.clip.split(",")])
    else:
        page, cap = find_caption(doc, a.label, a.page)
        if page is None:
            sys.exit(f"{a.label!r} caption not found; try --page, or crop by hand with --clip")
        rect = crop(page, cap, a.caption_above, a.top_min)
    page.get_pixmap(clip=rect, dpi=a.dpi).save(a.out)
    print(f"{a.out}: page {page.number + 1}, clip {','.join(str(round(v)) for v in rect)} "
          f"(open it and check before using)")


if __name__ == "__main__":
    main()
