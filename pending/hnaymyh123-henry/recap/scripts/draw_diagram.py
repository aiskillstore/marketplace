#!/usr/bin/env python3
"""draw_diagram.py: render a small JSON description as an architecture diagram PNG (CJK text supported).

Part three of a recap needs a diagram of the current architecture. Inline widgets don't display
in some interfaces, while an image shows up anywhere, so render it with this script and send the
PNG to the user. Requires matplotlib; without it, use only the text diagram in the brief.

Usage:
  python draw_diagram.py spec.json out.png

spec.json can be written in either of two ways.

1) Automatic row layout (simple, recommended): one row per layer from top to bottom; boxes in a
   row are spread evenly; arrows connect box ids.
{
  "rows": [
    [{"id": "ext", "title": "External data", "sub": "Prices · News", "color": "gray"}],
    [{"id": "jobs", "title": "Nightly jobs", "sub": "Fetch · Settle", "color": "teal"},
     {"id": "agent", "title": "Manager agent", "sub": "Reads ledger · Decides", "color": "purple"}],
    [{"id": "repo", "title": "Private repo", "sub": "Ledger · Daily calls", "color": "teal"}]
  ],
  "arrows": [
    {"from": "ext", "to": "jobs", "label": "fetch"},
    {"from": "agent", "to": "ext", "label": "search the web (new)", "dashed": true}
  ],
  "legend": "Purple = AI · Dashed = new"
}
Round-trip arrows between the same pair of boxes are offset automatically. An arrow that spans
several rows may cross the boxes in between; use the coordinate format for such diagrams.

2) Coordinate format (full control): the canvas is 680 wide with a 40 margin on each side; boxes
   take x, y, w, h (y grows downward). A box with "container": true is drawn as an enclosing frame
   with its title in the top-left corner. Arrow "from" / "to" are [x, y] points; "label_at" places
   the label and "label_ha" can be "left" (default) or "right". "height" sets the canvas height.
   See ../references/diagram-example.json for a complete example.

Common fields:
  color: gray / teal / purple / coral / blue / amber. Use one color per kind of thing; two or
         three colors per diagram is plenty.
  dashed: true draws a dashed outline or arrow, for marking what's new or not yet wired in.
  both: true draws a two-way arrow.
  legend: one line at the bottom explaining what the colors and dashes mean.
"""
import json
import sys

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.patches import FancyBboxPatch  # noqa: E402

# Try the common CJK fonts on each platform; matplotlib uses the first one installed
plt.rcParams["font.sans-serif"] = [
    "Microsoft YaHei", "PingFang SC", "Heiti SC", "Noto Sans CJK SC",
    "Source Han Sans SC", "WenQuanYi Micro Hei", "SimHei", "DejaVu Sans",
]
plt.rcParams["axes.unicode_minus"] = False

RAMPS = {  # fill, border, title, subtitle
    "gray": ("#F1EFE8", "#5F5E5A", "#444441", "#5F5E5A"),
    "teal": ("#E1F5EE", "#0F6E56", "#085041", "#0F6E56"),
    "purple": ("#EEEDFE", "#534AB7", "#3C3489", "#534AB7"),
    "coral": ("#FAECE7", "#993C1D", "#712B13", "#993C1D"),
    "blue": ("#E6F1FB", "#185FA5", "#0C447C", "#185FA5"),
    "amber": ("#FAEEDA", "#854F0B", "#633806", "#854F0B"),
}
LINE, MUTED = "#73726C", "#5F5E5A"
DASH = (0, (4, 3))
WIDTH, MARGIN, BOX_H, ROW_GAP, COL_GAP = 680, 40, 56, 70, 30


def layout_rows(rows):
    """Row layout: boxes in each row get equal widths. Returns the placed boxes and the content's bottom edge."""
    boxes, y = [], 30
    for row in rows:
        n = len(row)
        w = (WIDTH - 2 * MARGIN - COL_GAP * (n - 1)) / n
        for i, b in enumerate(row):
            boxes.append({**b, "x": MARGIN + i * (w + COL_GAP), "y": y, "w": w, "h": b.get("h", BOX_H)})
        y += max(b.get("h", BOX_H) for b in row) + ROW_GAP
    return boxes, y - ROW_GAP


def endpoints(a, b):
    """Start and end points of an arrow between two boxes: a vertical line through the middle of their
    horizontal overlap if there is one, otherwise a line between the centers of the facing edges."""
    if a["y"] + a["h"] <= b["y"]:  # a is above b
        y1, y2 = a["y"] + a["h"] + 2, b["y"] - 2
    elif b["y"] + b["h"] <= a["y"]:  # a is below b
        y1, y2 = a["y"] - 2, b["y"] + b["h"] + 2
    elif a["x"] < b["x"]:  # same row: connect the side edges
        return (a["x"] + a["w"] + 2, a["y"] + a["h"] / 2), (b["x"] - 2, b["y"] + b["h"] / 2)
    else:
        return (a["x"] - 2, a["y"] + a["h"] / 2), (b["x"] + b["w"] + 2, b["y"] + b["h"] / 2)
    left, right = max(a["x"], b["x"]), min(a["x"] + a["w"], b["x"] + b["w"])
    if right - left > 20:
        x = (left + right) / 2
        return (x, y1), (x, y2)
    return (a["x"] + a["w"] / 2, y1), (b["x"] + b["w"] / 2, y2)


def draw_box(ax, b):
    fill, stroke, tcol, scol = RAMPS.get(b.get("color", "gray"), RAMPS["gray"])
    container = b.get("container", False)
    ax.add_patch(FancyBboxPatch(
        (b["x"], b["y"]), b["w"], b["h"],
        boxstyle=f"round,pad=0,rounding_size={16 if container else 8}",
        facecolor=fill, edgecolor=stroke, linewidth=0.8,
        linestyle=DASH if b.get("dashed") else "solid",
    ))
    if container:
        ax.text(b["x"] + 20, b["y"] + 22, b["title"], ha="left", va="center",
                fontsize=10, color=tcol, fontweight="bold")
        return
    sub = b.get("sub")
    cx, cy = b["x"] + b["w"] / 2, b["y"] + b["h"] / 2
    ax.text(cx, cy - (9 if sub else 0), b["title"], ha="center", va="center",
            fontsize=10, color=tcol, fontweight="bold")
    if sub:
        ax.text(cx, cy + 10, sub, ha="center", va="center", fontsize=8.5, color=scol)


def draw_arrow(ax, p1, p2, a, label_side="right"):
    ax.annotate("", xy=p2, xytext=p1, arrowprops=dict(
        arrowstyle="<|-|>" if a.get("both") else "-|>", color=LINE, lw=1,
        linestyle=DASH if a.get("dashed") else "solid",
        shrinkA=0, shrinkB=0, mutation_scale=10,
    ))
    if not a.get("label"):
        return
    if a.get("label_at"):
        (lx, ly), ha = a["label_at"], a.get("label_ha", "left")
    else:
        mx, my = (p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2
        lx, ha = (mx - 8, "right") if label_side == "left" else (mx + 8, "left")
        ly = my
    ax.text(lx, ly, a["label"], ha=ha, va="center", fontsize=8.5, color=MUTED)


def main():
    if len(sys.argv) != 3:
        sys.exit("usage: python draw_diagram.py spec.json out.png")
    with open(sys.argv[1], encoding="utf-8") as fh:
        spec = json.load(fh)
    if "rows" in spec:
        boxes, bottom = layout_rows(spec["rows"])
    else:
        boxes = spec["boxes"]
        bottom = max(b["y"] + b["h"] for b in boxes)
    legend = spec.get("legend")
    height = spec.get("height") or bottom + (70 if legend else 30)
    by_id = {b["id"]: b for b in boxes if "id" in b}

    fig = plt.figure(figsize=(WIDTH / 100, height / 100), dpi=100)
    ax = fig.add_axes([0, 0, 1, 1])
    ax.set_xlim(0, WIDTH)
    ax.set_ylim(height, 0)  # y grows downward, matching the coordinate format
    ax.axis("off")
    for b in sorted(boxes, key=lambda b: not b.get("container", False)):  # frames first
        draw_box(ax, b)

    arrows = spec.get("arrows", [])
    pairs = {}
    for a in arrows:
        if isinstance(a["from"], str):
            pairs.setdefault(frozenset((a["from"], a["to"])), []).append(a)
    for a in arrows:
        side = "right"
        if isinstance(a["from"], str) and isinstance(a["to"], str):
            p1, p2 = endpoints(by_id[a["from"]], by_id[a["to"]])
            group = pairs[frozenset((a["from"], a["to"]))]
            if len(group) > 1 and p1[0] == p2[0]:  # round trip between the same boxes: offset sideways
                shift = (group.index(a) - (len(group) - 1) / 2) * 40
                p1, p2 = (p1[0] + shift, p1[1]), (p2[0] + shift, p2[1])
                side = "left" if shift < 0 else "right"
        elif isinstance(a["from"], list) and isinstance(a["to"], list):
            p1, p2 = tuple(a["from"]), tuple(a["to"])
        else:
            sys.exit(f"An arrow's from and to must both be box ids or both be [x, y] points: {a}")
        draw_arrow(ax, p1, p2, a, side)

    if legend:
        ax.text(WIDTH / 2, height - 26, legend, ha="center", va="center", fontsize=8.5, color=MUTED)
    fig.savefig(sys.argv[2], dpi=220, facecolor="white")
    print(f"diagram written: {sys.argv[2]}")


if __name__ == "__main__":
    main()
