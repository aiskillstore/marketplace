#!/usr/bin/env python3
"""Generate crisp 300-DPI editorial Chinese diagrams with semantic multi-hue palettes (v5.0).

Avoids monochrome AI-template monotony by pairing neutral paper/ink tones with
purposeful semantic accents (spruce, slate blue, indigo, ochre, terracotta).

Supported kinds:
- depth_layers (lit, exploded assemblies)
- isometric_layers
- process_flow
- architecture_layers
- ecosystem_cycle
- roadmap_gantt
- bar_line_chart
- horizontal_bar_notes   (NEW v5.0: survey pain points + right-side action callouts)
- quadrant_matrix        (NEW v5.0: 2x2 competitive positioning bubble chart)
- risk_heatmap           (NEW v5.0: probability x impact matrix + side mitigation legend)
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

import matplotlib
matplotlib.use("Agg")
import matplotlib.font_manager as fm
import matplotlib.patches as mpatches
import matplotlib.pyplot as plt
import numpy as np
from matplotlib.lines import Line2D
from matplotlib.patches import Circle, FancyArrowPatch, FancyBboxPatch

# Balanced editorial neutral + semantic accent palettes (NOT monochrome boxes!)
SEMANTIC = {
    "ink": "#1F2937",
    "slate": "#5B6573",
    "muted": "#7A8696",
    "line": "#D6DCE4",
    "paper": "#F6F7F9",
    "paper_warm": "#FAF9F7",
    "blue": "#35638C",
    "blue_soft": "#EDF3F8",
    "spruce": "#216A5A",
    "spruce_soft": "#EDF5F2",
    "indigo": "#4B567A",
    "indigo_soft": "#EFF1F7",
    "ochre": "#BF7D1F",
    "ochre_soft": "#FBF4E8",
    "terra": "#B24F3E",
    "terra_soft": "#F9EFED",
    "gray_bar": "#64748B",
}

PALETTES: dict[str, dict[str, str]] = {
    "eco_teal": {**SEMANTIC, "primary": "#1E5E52", "secondary": "#35638C", "accent": "#BF7D1F"},
    "academic_blue": {**SEMANTIC, "primary": "#1E3A5F", "secondary": "#2E6D7A", "accent": "#B24F3E"},
    "innovation_red": {**SEMANTIC, "primary": "#84262B", "secondary": "#35638C", "accent": "#BF7D1F"},
}

STAGE_COLORS = [
    ("#35638C", "#EDF3F8"),  # blue
    ("#4B567A", "#EFF1F7"),  # indigo
    ("#BF7D1F", "#FBF4E8"),  # ochre
    ("#216A5A", "#EDF5F2"),  # spruce
]


def configure_cjk_font(preferred: str | None = None) -> None:
    installed = {f.name for f in fm.fontManager.ttflist}
    candidates = [
        preferred, "Microsoft YaHei", "Noto Sans SC", "Noto Sans CJK SC",
        "PingFang SC", "WenQuanYi Micro Hei", "SimHei", "SimSun",
    ]
    chosen = [name for name in candidates if name and name in installed] or ["DejaVu Sans"]
    plt.rcParams["font.sans-serif"] = chosen + ["DejaVu Sans"]
    plt.rcParams["axes.unicode_minus"] = False


def render_process_flow(spec: dict[str, Any], p: dict[str, str], out: Path) -> None:
    steps = spec.get("steps", [])
    n = max(len(steps), 1)
    fig, ax = plt.subplots(figsize=(8.2, 3.15), dpi=300)
    fig.patch.set_facecolor("white")
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 40)
    ax.axis("off")

    ax.text(2.5, 37.0, spec.get("title", "项目推进工作流"), ha="left", va="center",
            fontsize=11.0, fontweight="bold", color=p["ink"])
    if spec.get("subtitle"):
        ax.text(2.5, 33.7, spec["subtitle"], ha="left", va="center", fontsize=7.6, color=p["muted"])

    left_x, right_x, gap = 2.5, 97.5, 3.0
    cw = (right_x - left_x - gap * (n - 1)) / n
    card_y, card_h = 10.2, 19.5

    ax.plot([left_x + cw / 2, right_x - cw / 2], [card_y + card_h, card_y + card_h],
            color=p["line"], lw=1.2, zorder=1)

    for i, st in enumerate(steps):
        cx = left_x + i * (cw + gap)
        mid_x = cx + cw / 2
        fg, bg = STAGE_COLORS[i % len(STAGE_COLORS)]

        ax.add_patch(FancyBboxPatch((cx, card_y), cw, card_h,
                                    boxstyle="round,pad=0.2,rounding_size=0.8",
                                    facecolor="white", edgecolor=p["line"], lw=0.95, zorder=2))
        ax.add_patch(FancyBboxPatch((cx, card_y + card_h - 1.3), cw, 1.3,
                                    boxstyle="round,pad=0.02,rounding_size=0.3",
                                    facecolor=fg, edgecolor=fg, lw=0.4, zorder=3))
        ax.add_patch(Circle((mid_x, card_y + card_h), 2.1, facecolor=fg, edgecolor="white", lw=1.8, zorder=5))
        ax.text(mid_x, card_y + card_h, f"{i + 1:02d}", ha="center", va="center",
                fontsize=7.3, fontweight="bold", color="white", zorder=6)

        if st.get("tag"):
            ax.text(mid_x, card_y + card_h - 4.3, st["tag"], ha="center", va="center",
                    fontsize=6.7, fontweight="bold", color=fg, zorder=4)
        ax.text(mid_x, card_y + card_h - 7.3, st.get("title", ""), ha="center", va="center",
                fontsize=8.5, fontweight="bold", color=p["ink"], zorder=4)
        ax.text(mid_x, card_y + 6.9, st.get("desc", ""), ha="center", va="center",
                fontsize=6.7, color=p["slate"], linespacing=1.42, zorder=4)

        if st.get("output"):
            ax.add_patch(FancyBboxPatch((cx + 0.5, 2.8), cw - 1.0, 4.7,
                                        boxstyle="round,pad=0.14,rounding_size=0.6",
                                        facecolor=bg, edgecolor=p["line"], lw=0.75, zorder=3))
            ax.text(mid_x, 5.15, st["output"], ha="center", va="center",
                    fontsize=6.5, fontweight="bold", color=fg, zorder=4)
            ax.add_patch(FancyArrowPatch((mid_x, card_y - 0.25), (mid_x, 7.75),
                                         arrowstyle="-|>", mutation_scale=7.5, lw=0.9, color=fg, zorder=4))

        if i < n - 1:
            ax.add_patch(FancyArrowPatch((cx + cw + 0.4, card_y + card_h * 0.48),
                                         (cx + cw + gap - 0.4, card_y + card_h * 0.48),
                                         arrowstyle="-|>", mutation_scale=10, lw=1.25, color=p["muted"], zorder=5))

    fig.savefig(out, dpi=300, bbox_inches="tight", pad_inches=0.10)
    plt.close(fig)


def render_architecture_layers(spec: dict[str, Any], p: dict[str, str], out: Path) -> None:
    """Multi-hue semantic architecture layers on clean white editorial canvas."""
    layers = spec.get("layers", [])
    ln = max(len(layers), 1)
    fig, ax = plt.subplots(figsize=(8.0, 1.12 * ln + 0.85), dpi=300)
    fig.patch.set_facecolor("white")
    y_max = 14.5 * ln + 10.5
    ax.set_xlim(0, 102)
    ax.set_ylim(0, y_max)
    ax.axis("off")

    ax.text(2.2, y_max - 2.6, spec.get("title", "系统架构图"), ha="left", va="center",
            fontsize=11.0, fontweight="bold", color=p["ink"])
    if spec.get("subtitle"):
        ax.text(2.2, y_max - 6.0, spec["subtitle"], ha="left", va="center", fontsize=7.6, color=p["muted"])

    band_h, gap_y = 11.0, 3.2
    layer_styles = [
        (p["blue"], p["blue_soft"]),     # bottom: sensing
        (p["indigo"], p["indigo_soft"]), # middle: edge computing
        (p["spruce"], p["spruce_soft"]), # top: execution/business
    ]
    rev = list(reversed(layers))
    for idx, layer in enumerate(rev):
        y = 1.8 + idx * (band_h + gap_y)
        fg, bg = layer_styles[idx % len(layer_styles)]
        ax.add_patch(FancyBboxPatch((2.0, y), 93.0, band_h, boxstyle="round,pad=0.2,rounding_size=0.8",
                                    facecolor=p["paper"], edgecolor=p["line"], lw=0.85, zorder=1))
        ax.add_patch(FancyBboxPatch((2.0, y), 13.0, band_h, boxstyle="round,pad=0.2,rounding_size=0.8",
                                    facecolor=fg, edgecolor=fg, lw=0.4, zorder=2))
        ax.text(8.5, y + band_h / 2, layer.get("name", ""), ha="center", va="center",
                fontsize=8.2, fontweight="bold", color="white", linespacing=1.42, zorder=3)

        nodes = layer.get("nodes", [])
        nn = max(len(nodes), 1)
        ax_x, av_w, gx = 17.0, 76.0, 2.0
        nw = (av_w - gx * (nn - 1)) / nn
        for j, nd in enumerate(nodes):
            bx = ax_x + j * (nw + gx)
            is_hi = bool(nd.get("highlight"))
            ec = p["ochre"] if is_hi else p["line"]
            top_c = p["ochre"] if is_hi else fg
            ax.add_patch(FancyBboxPatch((bx, y + 1.3), nw, band_h - 2.6,
                                        boxstyle="round,pad=0.16,rounding_size=0.6",
                                        facecolor=p["ochre_soft"] if is_hi else "white",
                                        edgecolor=ec, lw=1.15 if is_hi else 0.9, zorder=3))
            ax.plot([bx + 0.6, bx + nw - 0.6], [y + band_h - 1.3, y + band_h - 1.3],
                    color=top_c, lw=2.3, solid_capstyle="round", zorder=4)
            ax.text(bx + nw / 2, y + band_h * 0.63, nd.get("title", ""), ha="center", va="center",
                    fontsize=8.0, fontweight="bold", color=p["ink"], zorder=4)
            ax.text(bx + nw / 2, y + band_h * 0.33, nd.get("desc", ""), ha="center", va="center",
                    fontsize=6.6, color=p["slate"], linespacing=1.35, zorder=4)
            if idx < ln - 1 and nn == len(rev[idx + 1].get("nodes", [])):
                ax.add_patch(FancyArrowPatch((bx + nw / 2, y + band_h + 0.25),
                                             (bx + nw / 2, y + band_h + gap_y - 0.25),
                                             arrowstyle="-|>", mutation_scale=9.5, lw=1.15, color=p["muted"], zorder=5))

    if spec.get("feedback_label"):
        top_y = 1.8 + (ln - 1) * (band_h + gap_y) + band_h * 0.55
        bot_y = 1.8 + band_h * 0.45
        ax.add_patch(FancyArrowPatch((95.7, top_y), (95.7, bot_y),
                                     arrowstyle="-|>", mutation_scale=9.5, lw=1.15, linestyle="--",
                                     color=p["terra"], connectionstyle="arc3,rad=-0.12", zorder=5))
        ax.text(99.0, (top_y + bot_y) / 2, "\n".join(spec["feedback_label"]),
                ha="center", va="center", fontsize=6.5, color=p["terra"], fontweight="bold",
                bbox=dict(boxstyle="round,pad=0.22", facecolor="white", edgecolor=p["terra"], lw=0.75), zorder=6)

    fig.savefig(out, dpi=300, bbox_inches="tight", pad_inches=0.10)
    plt.close(fig)


def render_ecosystem_cycle(spec: dict[str, Any], p: dict[str, str], out: Path) -> None:
    """Stakeholder value/data exchange diagram using 4 distinct semantic colors."""
    fig, ax = plt.subplots(figsize=(8.0, 3.75), dpi=300)
    fig.patch.set_facecolor("white")
    ax.set_xlim(0, 100)
    ax.set_ylim(0, 47)
    ax.axis("off")

    ax.text(2.5, 44.0, spec.get("title", "协同业务流程与价值流转图"), ha="left", va="center",
            fontsize=11.0, fontweight="bold", color=p["ink"])
    if spec.get("subtitle"):
        ax.text(2.5, 40.6, spec["subtitle"], ha="left", va="center", fontsize=7.6, color=p["muted"])

    hx, hy, hw, hh = 36.2, 13.0, 27.6, 13.2
    ax.add_patch(FancyBboxPatch((hx, hy), hw, hh, boxstyle="round,pad=0.3,rounding_size=1.4",
                                facecolor=p["ink"], edgecolor=p["ink"], lw=0.8, zorder=4))
    hub = spec.get("center", {})
    ax.text(50, hy + hh * 0.64, hub.get("title", "核心平台"), ha="center", va="center",
            fontsize=9.3, fontweight="bold", color="white", zorder=5)
    ax.text(50, hy + hh * 0.29, hub.get("desc", ""), ha="center", va="center",
            fontsize=6.8, color="#D8DEE6", linespacing=1.35, zorder=5)

    positions = [(3.0, 24.4, "tl"), (73.0, 24.4, "tr"), (3.0, 2.8, "bl"), (73.0, 2.8, "br")]
    node_palette = [
        (p["ochre"], p["ochre_soft"]),
        (p["blue"], p["blue_soft"]),
        (p["indigo"], p["indigo_soft"]),
        (p["spruce"], p["spruce_soft"]),
    ]
    cw, ch = 24.0, 11.0
    for idx, ((nx, ny, corner), nd) in enumerate(zip(positions, spec.get("nodes", [])[:4])):
        fg, bg = node_palette[idx % len(node_palette)]
        ax.add_patch(FancyBboxPatch((nx, ny), cw, ch, boxstyle="round,pad=0.2,rounding_size=0.9",
                                    facecolor="white", edgecolor=p["line"], lw=1.0, zorder=3))
        ax.add_patch(FancyBboxPatch((nx, ny + ch - 1.3), cw, 1.3, boxstyle="round,pad=0.02,rounding_size=0.3",
                                    facecolor=fg, edgecolor=fg, lw=0.4, zorder=4))
        ax.text(nx + cw / 2, ny + ch * 0.62, nd.get("title", ""), ha="center", va="center",
                fontsize=8.1, fontweight="bold", color=p["ink"], zorder=5)
        ax.text(nx + cw / 2, ny + ch * 0.29, nd.get("desc", ""), ha="center", va="center",
                fontsize=6.55, color=p["slate"], linespacing=1.35, zorder=5)

        if corner == "tl":
            start, end, lx, ly = (nx + cw + 0.4, ny + 4.3), (hx - 0.5, hy + hh - 2.6), 31.3, 28.4
        elif corner == "tr":
            start, end, lx, ly = (hx + hw + 0.5, hy + hh - 2.6), (nx - 0.4, ny + 4.3), 68.7, 28.4
        elif corner == "bl":
            start, end, lx, ly = (nx + cw + 0.4, ny + 6.7), (hx - 0.5, hy + 2.8), 31.3, 11.5
        else:
            start, end, lx, ly = (hx + hw + 0.5, hy + 2.8), (nx - 0.4, ny + 6.7), 68.7, 11.5

        ax.add_patch(FancyArrowPatch(start, end, arrowstyle="-|>", mutation_scale=9.5, lw=1.25, color=fg, zorder=2))
        if nd.get("flow"):
            ax.text(lx, ly, nd["flow"], ha="center", va="center", fontsize=6.25, fontweight="bold",
                    color=fg, bbox=dict(boxstyle="round,pad=0.22", facecolor=bg, edgecolor=fg, lw=0.65), zorder=6)

    fig.savefig(out, dpi=300, bbox_inches="tight", pad_inches=0.10)
    plt.close(fig)


def render_roadmap_gantt(spec: dict[str, Any], p: dict[str, str], out: Path) -> None:
    tasks = spec.get("tasks", [])
    total_units = int(spec.get("total_units", 12))
    unit_labels = spec.get("unit_labels", [f"M{i}" for i in range(1, total_units + 1)])
    n = max(len(tasks), 1)
    fig, ax = plt.subplots(figsize=(8.2, 0.50 * n + 1.55), dpi=300)
    fig.patch.set_facecolor("white")
    ax.set_facecolor("white")

    for q in range(0, total_units, 3):
        if (q // 3) % 2 == 0:
            ax.axvspan(q, min(q + 3, total_units), color=p["paper"], zorder=0)
        if q > 0:
            ax.axvline(q, color=p["line"], linestyle="--", lw=0.85, zorder=1)
        ax.text(q + min(3, total_units - q) / 2, n - 0.14, f"Q{q // 3 + 1}", ha="center", va="bottom",
                fontsize=7.6, fontweight="bold", color=p["slate"])

    bar_colors = [p["blue"], p["terra"], p["spruce"], p["ochre"], p["indigo"], p["primary"]]
    for idx, t in enumerate(tasks):
        y = n - 1 - idx
        start, end = float(t.get("start", 0)), float(t.get("end", 1))
        bar_c = p["ochre"] if t.get("highlight") else bar_colors[idx % len(bar_colors)]
        ax.barh(y, end - start, left=start, height=0.50, color=bar_c, edgecolor="white", lw=0.8, zorder=3)
        if t.get("milestone"):
            ax.scatter([end], [y], marker="D", s=46, color=p["ink"], edgecolor="white", lw=0.9, zorder=5)
        lbl = t.get("badge", "")
        if lbl:
            outside = end < total_units - 2.3
            ax.text(end + 0.22 if outside else (start + end) / 2, y, lbl,
                    ha="left" if outside else "center", va="center",
                    fontsize=6.55, fontweight="bold", color=p["ink"] if outside else "white", zorder=6)

    ax.set_yticks(range(n))
    ax.set_yticklabels([t.get("label", "") for t in reversed(tasks)], fontsize=7.9, color=p["ink"])
    ax.set_xticks(np.arange(0.5, total_units, 1.0))
    ax.set_xticklabels(unit_labels[:total_units], fontsize=7.5, color=p["muted"])
    ax.set_xlim(0, total_units + 0.5)
    ax.set_ylim(-0.6, n + 0.22)
    for sp in ("top", "right"):
        ax.spines[sp].set_visible(False)
    ax.spines["left"].set_color(p["line"])
    ax.spines["bottom"].set_color(p["line"])
    ax.set_title(spec.get("title", "实施进度与里程碑路线图"), loc="left", fontsize=10.6,
                 fontweight="bold", color=p["ink"], pad=12)

    handles = [
        mpatches.Patch(color=p["blue"], label="研发与验证执行"),
        mpatches.Patch(color=p["ochre"], label="认证与关键节点"),
        Line2D([0], [0], marker="D", color="w", markerfacecolor=p["ink"], markersize=6.0, label="里程碑验收"),
    ]
    ax.legend(handles=handles, loc="upper center", bbox_to_anchor=(0.5, -0.15), ncol=3, fontsize=7.2, frameon=False)
    plt.tight_layout()
    fig.savefig(out, dpi=300, bbox_inches="tight", pad_inches=0.10)
    plt.close(fig)


def render_horizontal_bar_notes(spec: dict[str, Any], p: dict[str, str], out: Path) -> None:
    """Horizontal ranked bar chart with right-side design-response annotations (replaces dull tables!)."""
    items = spec.get("items", [])
    n = max(len(items), 1)
    fig, ax = plt.subplots(figsize=(8.2, 0.62 * n + 1.45), dpi=300)
    fig.patch.set_facecolor("white")
    ax.set_facecolor("white")

    items_rev = list(reversed(items))
    y = np.arange(n)
    vals = [float(it.get("value", 0)) for it in items_rev]
    labels = [it.get("label", "") for it in items_rev]
    counts = [it.get("count", "") for it in items_rev]
    notes = [it.get("note", "") for it in items_rev]
    max_v = float(spec.get("max_value", 100.0))

    bar_palette = [p["blue"], p["indigo"], p["ochre"], p["terra"]]
    colors = [bar_palette[n - 1 - i] if (n - 1 - i) < len(bar_palette) else p["slate"] for i in range(n)]
    # Make #1 pain point terracotta for immediate visual hierarchy
    if n >= 1:
        colors[-1] = p["terra"]

    # Background track bars
    ax.barh(y, [max_v] * n, height=0.52, color=p["paper"], edgecolor="none", zorder=1)
    ax.barh(y, vals, height=0.52, color=colors, edgecolor="none", zorder=3)

    for yi, v, cnt, nt, col in zip(y, vals, counts, notes, colors):
        cnt_str = f"（{cnt}）" if cnt else ""
        ax.text(v + max_v * 0.015, yi, f"{v:.1f}% {cnt_str}", va="center", ha="left",
                fontsize=7.8, fontweight="bold", color=col, zorder=5)
        if nt:
            ax.text(max_v * 1.03, yi, f"→ {nt}", va="center", ha="left",
                    fontsize=7.3, color=p["slate"], zorder=5)

    ax.set_yticks(y)
    ax.set_yticklabels(labels, fontsize=8.3, color=p["ink"], fontweight="bold")
    ax.set_xlim(0, max_v * 1.62)
    ax.set_xticks([0, 25, 50, 75, 100] if max_v == 100 else np.linspace(0, max_v, 5))
    ax.set_xticklabels([f"{int(t)}%" for t in ax.get_xticks()], fontsize=7.3, color=p["muted"])
    ax.xaxis.grid(True, linestyle="--", alpha=0.5, color=p["line"], zorder=0)
    for sp in ("top", "right"):
        ax.spines[sp].set_visible(False)
    ax.spines["left"].set_color(p["line"])
    ax.spines["bottom"].set_color(p["line"])

    ax.text(0, n - 0.12, spec.get("title", "核心痛点分布与对应设计响应"), fontsize=10.8, fontweight="bold",
            color=p["ink"], ha="left", va="bottom")
    if spec.get("subtitle"):
        ax.text(max_v * 1.03, n - 0.36, spec["subtitle"], fontsize=7.2, fontweight="bold",
                color=p["muted"], ha="left", va="bottom")
    ax.set_ylim(-0.55, n + 0.15)
    if spec.get("footnote"):
        fig.text(0.02, 0.012, spec["footnote"], fontsize=6.4, color=p["muted"])
        plt.tight_layout(rect=[0, 0.04, 1, 1])
    else:
        plt.tight_layout()
    fig.savefig(out, dpi=300)
    plt.close(fig)


def render_quadrant_matrix(spec: dict[str, Any], p: dict[str, str], out: Path) -> None:
    """2x2 competitive positioning bubble matrix (replaces repetitive comparison tables)."""
    if not all(spec.get(key) for key in ("xlabel", "ylabel", "points")):
        raise ValueError("quadrant_matrix 需提供 xlabel、ylabel 和有依据的 points")
    for point in spec["points"]:
        if not all(0 <= float(point[key]) <= 100 for key in ("x", "y")):
            raise ValueError("四象限坐标必须在 0–100 之间")
    fig, ax = plt.subplots(figsize=(7.6, 3.85), dpi=300)
    fig.patch.set_facecolor("white")
    ax.set_facecolor("white")
    ax.axvline(50, color=p["line"], linestyle="--", lw=1.0, zorder=1)
    ax.axhline(50, color=p["line"], linestyle="--", lw=1.0, zorder=1)

    quad_labels = spec.get("quadrants", ["", "", "", ""])
    ax.text(3, 96, quad_labels[0], fontsize=6.9, color=p["muted"], va="top", ha="left")
    ax.text(97, 96, quad_labels[1], fontsize=6.9, color=p["muted"], va="top", ha="right")
    ax.text(3, 4, quad_labels[2], fontsize=6.9, color=p["muted"], va="bottom", ha="left")
    ax.text(97, 4, quad_labels[3], fontsize=6.9, color=p["muted"], va="bottom", ha="right")

    for pt in spec.get("points", []):
        px, py = float(pt["x"]), float(pt["y"])
        sz = float(pt.get("size", 320))
        is_self = bool(pt.get("self"))
        c = p["spruce"] if is_self else pt.get("color", p["gray_bar"])
        ax.scatter([px], [py], s=sz, color=c, alpha=0.9 if is_self else 0.72,
                   edgecolors="white", linewidths=1.8, zorder=4 if is_self else 3)
        ox, oy = pt.get("offset", [0, 7.5])
        ax.text(px + ox, py + oy, pt["label"], ha="center", va="bottom" if oy >= 0 else "top",
                fontsize=7.6 if is_self else 7.2, fontweight="bold" if is_self else "normal",
                color=p["spruce"] if is_self else p["ink"], zorder=6)

    ax.set_xlim(0, 100)
    ax.set_ylim(0, 100)
    ax.set_xticks([15, 50, 85])
    ax.set_xticklabels(spec.get("x_ticks", ["低", "中", "高"]), fontsize=7.6, color=p["slate"])
    ax.set_yticks([15, 50, 85])
    ax.set_yticklabels(spec.get("y_ticks", ["低", "中", "高"]), fontsize=7.6, color=p["slate"])
    ax.set_xlabel(spec["xlabel"], fontsize=8.6, color=p["ink"], labelpad=6)
    ax.set_ylabel(spec["ylabel"], fontsize=8.6, color=p["ink"], labelpad=6)
    for sp in ("top", "right"):
        ax.spines[sp].set_visible(False)
    ax.spines["left"].set_color(p["line"])
    ax.spines["bottom"].set_color(p["line"])
    ax.set_title(spec.get("title", "竞品与替代方案定位四象限图"), loc="left", fontsize=10.8,
                 fontweight="bold", color=p["ink"], pad=11)
    if spec.get("footnote"):
        fig.text(0.02, 0.012, spec["footnote"], fontsize=6.4, color=p["muted"])
        plt.tight_layout(rect=[0, 0.04, 1, 1])
    else:
        plt.tight_layout()
    fig.savefig(out, dpi=300)
    plt.close(fig)


def render_risk_heatmap(spec: dict[str, Any], p: dict[str, str], out: Path) -> None:
    """3x3 probability-impact risk matrix with clean right-side mitigation notes."""
    fig = plt.figure(figsize=(8.2, 3.35), dpi=300)
    fig.patch.set_facecolor("white")
    ax = fig.add_axes([0.11, 0.16, 0.34, 0.68])
    ax_txt = fig.add_axes([0.48, 0.10, 0.50, 0.78])
    ax_txt.axis("off")

    grid_colors = [
        ["#EFF5F2", "#FBF4E8", "#F9E7E3"],  # low prob
        ["#EFF5F2", "#FBF4E8", "#F4CFC8"],  # med prob
        ["#FBF4E8", "#F4CFC8", "#EBB8AE"],  # high prob
    ]
    for r in range(3):
        for c in range(3):
            ax.add_patch(mpatches.Rectangle((c, r), 1, 1, facecolor=grid_colors[r][c], edgecolor="white", lw=1.8))

    risks = spec.get("risks", [])
    for rk in risks:
        rx, ry = float(rk["x"]), float(rk["y"])
        col = p["terra"] if (rx >= 2 and ry >= 1.5) or (rx + ry >= 3.6) else p["ochre"]
        ax.add_patch(Circle((rx, ry), 0.17, facecolor=col, edgecolor="white", lw=1.4, zorder=5))
        ax.text(rx, ry, rk["code"], ha="center", va="center", fontsize=6.9, fontweight="bold", color="white", zorder=6)

    ax.set_xlim(0, 3)
    ax.set_ylim(0, 3)
    ax.set_xticks([0.5, 1.5, 2.5])
    ax.set_xticklabels(["低影响", "中影响", "高影响"], fontsize=7.6, color=p["slate"])
    ax.set_yticks([0.5, 1.5, 2.5])
    ax.set_yticklabels(["低概率", "中概率", "高概率"], fontsize=7.6, color=p["slate"])
    ax.tick_params(length=0)
    for sp in ax.spines.values():
        sp.set_visible(False)

    fig.text(0.03, 0.91, spec.get("title", "项目风险评估矩阵与应对预案"), fontsize=10.8, fontweight="bold", color=p["ink"])

    # Right-side structured mitigation list (clean editorial dividers, zero green boxes!)
    rn = max(len(risks), 1)
    step_y = 0.92 / rn
    for i, rk in enumerate(risks):
        yt = 0.92 - i * step_y
        col = p["terra"] if (float(rk["x"]) + float(rk["y"]) >= 3.6) else p["ochre"]
        ax_txt.add_patch(FancyBboxPatch((0.0, yt - 0.09), 0.085, 0.10, boxstyle="round,pad=0.01,rounding_size=0.02",
                                        facecolor=col, edgecolor="none", transform=ax_txt.transAxes))
        ax_txt.text(0.042, yt - 0.04, rk["code"], ha="center", va="center", fontsize=6.9, fontweight="bold",
                    color="white", transform=ax_txt.transAxes)
        ax_txt.text(0.115, yt - 0.015, rk["title"], ha="left", va="center", fontsize=8.0, fontweight="bold",
                    color=p["ink"], transform=ax_txt.transAxes)
        ax_txt.text(0.115, yt - 0.105, f"触发：{rk['trigger']}   |   预案：{rk['plan']}",
                    ha="left", va="center", fontsize=6.55, color=p["slate"], transform=ax_txt.transAxes)
        if i < rn - 1:
            ax_txt.plot([0.0, 0.99], [yt - step_y + 0.055, yt - step_y + 0.055],
                        color=p["line"], lw=0.65, transform=ax_txt.transAxes)

    fig.savefig(out, dpi=300)
    plt.close(fig)


def render_bar_line_chart(spec: dict[str, Any], p: dict[str, str], out: Path) -> None:
    """Multi-hue editorial bar + line chart (neutral + semantic colors, clean white canvas)."""
    labels = spec.get("labels", [])
    x = np.arange(len(labels))
    fig, ax1 = plt.subplots(figsize=(7.9, 3.70), dpi=300)
    fig.patch.set_facecolor("white")
    ax1.set_facecolor("white")

    mode = spec.get("mode", "grouped")
    series = spec.get("bars", [])
    legend_handles = []

    if mode == "stacked":
        bottom = np.zeros(len(labels), dtype=float)
        w = 0.52
        defaults = [p["gray_bar"], p["blue"], p["ochre_soft"]]
        for idx, s in enumerate(series):
            vals = np.array([0.0 if v is None else float(v) for v in s.get("values", [])])
            mask = np.array([v is not None for v in s.get("values", [])])
            c = s.get("color") or defaults[idx % 3]
            ec = s.get("edgecolor") or c
            ls = s.get("linestyle", "-")
            ax1.bar(x[mask], vals[mask], bottom=bottom[mask], width=w, color=c, edgecolor=ec,
                    linewidth=1.5 if ls == "--" else 0.3, linestyle=ls, zorder=3)
            for xi, bi, vi in zip(x[mask], bottom[mask], vals[mask]):
                if vi > 0 and s.get("show_inner", False):
                    ax1.text(xi, bi + vi / 2, f"{vi:,.1f}", ha="center", va="center",
                             fontsize=7.3, color="white", fontweight="bold")
            bottom[mask] += vals[mask]
            legend_handles.append(mpatches.Patch(facecolor=c, edgecolor=ec, linestyle=ls, label=s.get("name", "")))
        for xi, tot in enumerate(bottom):
            suffix = spec.get("total_suffixes", [""] * len(labels))[xi]
            ax1.text(xi, tot + max(bottom) * 0.032, f"{tot:,.1f}{suffix}", ha="center", va="bottom",
                     fontsize=8.3, fontweight="bold", color=p["ink"] if not suffix else p["ochre"])
    else:
        nb = max(len(series), 1)
        w = 0.70 / nb
        defaults = [p["ink"], p["blue"], p["spruce"]]
        for idx, s in enumerate(series):
            raw_vals = [float(v) for v in s.get("values", [])]
            offset = (idx - (nb - 1) / 2) * w
            if s.get("color_neg"):
                cs = [p["terra"] if v < 0 else p["spruce"] for v in raw_vals]
                ax1.bar(x + offset, raw_vals, width=w, color=cs, zorder=3)
                legend_handles.append(mpatches.Patch(color=p["spruce"], label=s.get("name", "") + "（盈利）"))
                legend_handles.append(mpatches.Patch(color=p["terra"], label=s.get("name", "") + "（亏损）"))
            else:
                c = s.get("color") or defaults[idx % 3]
                ax1.bar(x + offset, raw_vals, width=w, color=c, zorder=3)
                legend_handles.append(mpatches.Patch(color=c, label=s.get("name", "")))
            span = max(abs(val) for val in raw_vals) if raw_vals else 1.0
            for xi, v in enumerate(raw_vals):
                va = "top" if v < 0 else "bottom"
                dy = -span * 0.03 if v < 0 else span * 0.02
                ax1.text(xi + offset, v + dy, f"{v:.1f}", ha="center", va=va,
                         fontsize=7.2, fontweight="bold", color=p["terra"] if v < 0 else p["ink"])
        ax1.axhline(0, color=p["ink"], lw=0.75, zorder=2)

    line_spec = spec.get("line")
    if line_spec:
        vals = [float(v) for v in line_spec.get("values", [])]
        lc = line_spec.get("color", p["ochre"])
        if line_spec.get("secondary_axis"):
            ax2 = ax1.twinx()
            ax2.plot(x, vals, color=lc, marker="s", lw=1.9, markersize=5.0, zorder=4)
            for xi, v in enumerate(vals):
                ax2.text(xi, v + line_spec.get("label_offset", 2.8), f"{v:.1f}%", ha="center", va="bottom",
                         fontsize=7.4, fontweight="bold", color=lc)
            ax2.set_ylabel(line_spec.get("ylabel", ""), fontsize=8.4, color=lc)
            ax2.set_ylim(*line_spec.get("ylim", [0, max(vals) * 1.6]))
            ax2.spines["top"].set_visible(False)
            ax2.spines["right"].set_color(p["line"])
        else:
            ax1.plot(x, vals, color=lc, marker="o", lw=1.9, markersize=5.2, zorder=4)
        legend_handles.append(Line2D([0], [0], color=lc, marker="s" if line_spec.get("secondary_axis") else "o",
                                     lw=1.9, markersize=5.0, label=line_spec.get("name", "")))

    ann = spec.get("annotation")
    if ann:
        ax1.annotate(ann["text"], xy=tuple(ann["xy"]), xytext=tuple(ann["xytext"]), ha="center",
                     fontsize=7.2, color=p["ink"],
                     bbox=dict(boxstyle="round,pad=0.3", facecolor=p["paper_warm"], edgecolor=p["line"], lw=0.85),
                     arrowprops=dict(arrowstyle="->", color=p["muted"], lw=0.95))

    ax1.set_xticks(x)
    ax1.set_xticklabels(labels, fontsize=8.2, color=p["ink"])
    ax1.set_ylabel(spec.get("ylabel", ""), fontsize=8.5, color=p["slate"])
    if spec.get("ylim"):
        ax1.set_ylim(*spec["ylim"])
    ax1.yaxis.grid(True, linestyle="--", alpha=0.5, color=p["line"], zorder=0)
    for sp in ("top", "right"):
        ax1.spines[sp].set_visible(False)
    ax1.spines["left"].set_color(p["line"])
    ax1.spines["bottom"].set_color(p["line"])
    ax1.set_title(spec.get("title", ""), loc="left", fontsize=10.6, fontweight="bold", color=p["ink"], pad=11)
    ax1.legend(handles=legend_handles, loc="upper left", fontsize=7.1, frameon=True,
               facecolor="white", edgecolor=p["line"], ncol=2)

    if spec.get("footnote"):
        fig.text(0.015, 0.012, spec["footnote"], fontsize=6.4, color=p["muted"])
        plt.tight_layout(rect=[0, 0.04, 1, 1])
    else:
        plt.tight_layout()
    fig.savefig(out, dpi=300)
    plt.close(fig)


from isometric import render_isometric
from depth_render import render_depth

RENDERERS = {
    "isometric_layers": render_isometric,
    "depth_layers": render_depth,
    "process_flow": render_process_flow,
    "architecture_layers": render_architecture_layers,
    "ecosystem_cycle": render_ecosystem_cycle,
    "roadmap_gantt": render_roadmap_gantt,
    "bar_line_chart": render_bar_line_chart,
    "horizontal_bar_notes": render_horizontal_bar_notes,
    "quadrant_matrix": render_quadrant_matrix,
    "risk_heatmap": render_risk_heatmap,
}


def generate_diagram(spec: dict[str, Any], out_path: Path, theme: str = "eco_teal", font: str | None = None) -> Path:
    configure_cjk_font(font)
    palette = PALETTES.get(spec.get("theme", theme), PALETTES["eco_teal"])
    kind = spec.get("kind", "process_flow")
    if kind not in RENDERERS:
        raise ValueError(f"不支持的图表类型：{kind}（可选：{', '.join(RENDERERS)}）")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    RENDERERS[kind](spec, palette, out_path)
    return out_path


def main() -> int:
    parser = argparse.ArgumentParser(description="生成多色语义、编辑杂志风格的 300-DPI 竞赛图表 (v5.0)")
    parser.add_argument("spec", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--theme", default="eco_teal", choices=tuple(PALETTES))
    parser.add_argument("--font", default=None)
    args = parser.parse_args()
    spec = json.loads(args.spec.read_text(encoding="utf-8-sig"))
    generate_diagram(spec, args.output.resolve(), theme=args.theme, font=args.font)
    print(json.dumps({"output": str(args.output.resolve()), "kind": spec.get("kind")}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
