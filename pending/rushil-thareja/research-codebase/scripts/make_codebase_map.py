#!/usr/bin/env python3
"""Generate CODEBASE.pdf in the repo root: a short visual map of the code.

Usage: python scripts/make_codebase_map.py          (rewrite CODEBASE.pdf; -q for quiet)
       python scripts/make_codebase_map.py --check  (exit 1 if it is out of date)

Page 1 shows how packages connect. The next pages show what is in each package.
A last page lists things to tidy, if there are any. Needs matplotlib.
"""

from __future__ import annotations

import ast
import hashlib
import json
import pathlib
import sys
import textwrap

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / "src", ROOT / "CODEBASE.pdf"
BIG_FILE = 400
TOP_OK = {"src", "tests", "docs", "experiments", "scripts", "scratch", "data", "sources"}
ROOT_OK = {
    "README.md",
    "CLAUDE.md",
    "AGENTS.md",
    "CODEBASE.pdf",
    "STRUCTURE.md",
    "pyproject.toml",
    "uv.lock",
    ".gitignore",
    ".env.example",
}
SKIP = {".git", ".venv", "venv", "__pycache__", "node_modules"}
INK, MUTED, LINE, FILL, ACCENT, WARN = (
    "#1c1c1a",
    "#77756f",
    "#d8d5cc",
    "#f5f3ee",
    "#534ab7",
    "#b0661a",
)


def first_line(doc):
    """Return the first line of a docstring, or an empty string."""
    return doc.strip().splitlines()[0] if doc and doc.strip() else ""


def collect():
    """Read every package under src/<top>: files, line counts, descriptions, imports."""
    tops = (
        sorted(p for p in SRC.iterdir() if p.is_dir() and p.name not in SKIP)
        if SRC.exists()
        else []
    )
    if not tops:
        return "", []
    top, pkgs = tops[0], []
    for pkg in sorted(p for p in top.iterdir() if p.is_dir() and p.name not in SKIP):
        files, uses, doc = [], set(), ""
        for f in sorted(pkg.rglob("*.py")):
            text = f.read_text(errors="replace")
            try:
                tree = ast.parse(text)
            except SyntaxError:
                tree = None
            fdoc = first_line(ast.get_docstring(tree)) if tree else ""
            for node in ast.walk(tree) if tree else []:
                mods = (
                    [node.module]
                    if isinstance(node, ast.ImportFrom) and node.module and node.level == 0
                    else [a.name for a in node.names]
                    if isinstance(node, ast.Import)
                    else []
                )
                uses |= {m.split(".")[1] for m in mods if m.startswith(top.name + ".")}
            rel = f.relative_to(pkg).as_posix()
            if rel == "__init__.py":
                doc = fdoc
                continue
            files.append(
                {"rel": rel, "lines": text.count("\n") + 1, "doc": fdoc, "ok": tree is not None}
            )
        pkgs.append({"name": pkg.name, "doc": doc, "files": files, "uses": uses - {pkg.name}})
    names = {p["name"] for p in pkgs}
    for p in pkgs:
        p["uses"] = sorted(p["uses"] & names)
    return top.name, pkgs


def levels(pkgs):
    """Give each package a level: 0 for foundations, higher for packages that use them."""
    by, memo = {p["name"]: p for p in pkgs}, {}

    def lvl(n, seen=()):
        if n not in memo:
            deps = [d for d in by[n]["uses"] if d not in seen]
            memo[n] = 0 if not deps else 1 + max(lvl(d, seen + (n,)) for d in deps)
        return memo[n]

    for n in by:
        lvl(n)
    return memo


def direct_edges(pkgs):
    """Drop links already implied by a chain of other links."""
    by = {p["name"]: p for p in pkgs}

    def reach(n, seen):
        for d in by[n]["uses"]:
            if d not in seen:
                seen.add(d)
                reach(d, seen)
        return seen

    edges = []
    for p in pkgs:
        indirect = set().union(*(reach(d, set()) for d in p["uses"])) if p["uses"] else set()
        edges += [(p["name"], d) for d in p["uses"] if d not in indirect]
    return edges


def tidy_notes(pkgs):
    """List what is missing or out of place: descriptions, big files, stray files."""
    notes = []
    for p in pkgs:
        if not p["doc"]:
            notes.append(f"{p['name']}/ has no one-line description in __init__.py")
        for f in p["files"]:
            if not f["ok"]:
                notes.append(f"{p['name']}/{f['rel']} does not parse")
            elif not f["doc"]:
                notes.append(f"{p['name']}/{f['rel']} has no description")
            if f["lines"] > BIG_FILE:
                notes.append(f"{p['name']}/{f['rel']} is {f['lines']} lines; consider splitting")
    for item in sorted(ROOT.iterdir()):
        if item.name in SKIP or item.name.startswith("."):
            continue
        if item.is_dir() and item.name not in TOP_OK:
            notes.append(f"{item.name}/ is not in the agreed folder layout")
        if item.is_file() and item.name not in ROOT_OK:
            notes.append(f"{item.name} does not belong in the repo root")
    return notes


def new_page(pdf_title):
    """Start an A4 landscape page with a title."""
    import matplotlib.pyplot as plt

    fig = plt.figure(figsize=(11.69, 8.27))
    ax = fig.add_axes([0, 0, 1, 1])
    ax.set_xlim(0, 100), ax.set_ylim(0, 70), ax.axis("off")
    ax.text(5, 65, pdf_title, fontsize=20, fontweight="bold", color=INK, va="center")
    return fig, ax


def box(ax, x, y, w, h, edge=ACCENT, fill=FILL, lw=1.2):
    """Draw a rounded box."""
    from matplotlib.patches import FancyBboxPatch

    ax.add_patch(
        FancyBboxPatch(
            (x, y), w, h, boxstyle="round,pad=0,rounding_size=1.2", fc=fill, ec=edge, lw=lw
        )
    )


def page_connections(pdf, top, pkgs):
    """Page 1: one box per package, arrows for 'uses'."""
    from matplotlib.patches import FancyArrowPatch

    fig, ax = new_page("How the code connects")
    n_files = sum(len(p["files"]) for p in pkgs)
    n_lines = sum(f["lines"] for p in pkgs for f in p["files"])
    ax.text(
        5,
        61,
        f"src/{top}   ·   {len(pkgs)} packages   ·   {n_files} files   ·   "
        f"{n_lines:,} lines   ·   an arrow means 'uses'",
        fontsize=10,
        color=MUTED,
        va="center",
    )
    lv, rows = levels(pkgs), {}
    for n, level in lv.items():
        rows.setdefault(level, []).append(n)
    top_l = max(rows) if rows else 0
    widest = max((len(names) for names in rows.values()), default=1)
    w, h = min(18, (90 - (widest - 1) * 2) / widest), 8  # shrink boxes so a full row fits
    name_size = 13 if w >= 14 else 11
    pos = {}
    for level, names in rows.items():
        names.sort()
        gap = min(8, (90 - len(names) * w) / max(len(names) - 1, 1))
        x0 = 50 - (len(names) * w + (len(names) - 1) * gap) / 2
        y = 6 + (level * (46 / top_l) if top_l else 23)
        for i, n in enumerate(names):
            pos[n] = (x0 + i * (w + gap), y)
    for a, b in direct_edges(pkgs):
        (x1, y1), (x2, y2) = pos[a], pos[b]
        ax.add_patch(
            FancyArrowPatch(
                (x1 + w / 2, y1),
                (x2 + w / 2, y2 + h + 0.4),
                arrowstyle="-|>",
                mutation_scale=14,
                color=MUTED,
                lw=1.1,
                connectionstyle="arc3,rad=0.08",
                zorder=1,
            )
        )
    by = {p["name"]: p for p in pkgs}
    for n, (x, y) in pos.items():
        box(ax, x, y, w, h)
        k = len(by[n]["files"])
        ax.text(
            x + w / 2,
            y + h * 0.62,
            n,
            ha="center",
            va="center",
            fontsize=name_size,
            fontweight="bold",
            color=INK,
            zorder=3,
        )
        ax.text(
            x + w / 2,
            y + h * 0.26,
            f"{k} file{'s' if k != 1 else ''}",
            ha="center",
            va="center",
            fontsize=9,
            color=MUTED,
            zorder=3,
        )
    pdf.savefig(fig)


def pages_packages(pdf, pkgs):
    """One card per package, with a bar for each file's length."""
    lv = levels(pkgs)
    order = sorted(pkgs, key=lambda p: (-lv[p["name"]], p["name"]))
    biggest = max((f["lines"] for p in pkgs for f in p["files"]), default=1)
    cw, ch, per_card = 28, 26, 7
    for start in range(0, len(order), 6):
        fig, ax = new_page("What is in each package")
        ax.text(
            5,
            61,
            "Bars show file length. Top of the stack first, foundations last.",
            fontsize=10,
            color=MUTED,
            va="center",
        )
        for i, p in enumerate(order[start : start + 6]):
            x, y = 5 + (i % 3) * (cw + 3), 31 - (i // 3) * (ch + 3)
            box(ax, x, y, cw, ch, edge=LINE, fill="white")
            ax.text(
                x + 1.5,
                y + ch - 2.6,
                p["name"],
                fontsize=13,
                fontweight="bold",
                color=ACCENT,
                va="center",
            )
            doc = (
                textwrap.shorten(p["doc"], 46, placeholder="…")
                if p["doc"]
                else "no description yet"
            )
            ax.text(
                x + 1.5,
                y + ch - 5.4,
                doc,
                fontsize=8,
                color=MUTED if p["doc"] else WARN,
                va="center",
            )
            for j, f in enumerate(p["files"][:per_card]):
                fy = y + ch - 9 - j * 2.3
                ax.text(
                    x + 1.5,
                    fy,
                    textwrap.shorten(f["rel"], 24, placeholder="…"),
                    fontsize=8,
                    family="monospace",
                    color=INK if f["doc"] else WARN,
                    va="center",
                )
                ax.barh(
                    fy,
                    max(0.4, 9 * f["lines"] / biggest),
                    left=x + 15,
                    height=1.1,
                    color=WARN if f["lines"] > BIG_FILE else ACCENT,
                    alpha=0.75,
                )
                ax.text(
                    x + cw - 1,
                    fy,
                    str(f["lines"]),
                    fontsize=7,
                    color=MUTED,
                    va="center",
                    ha="right",
                )
            extra = len(p["files"]) - per_card
            if extra > 0:
                ax.text(
                    x + 1.5, y + 1.6, f"+ {extra} more files", fontsize=8, color=MUTED, va="center"
                )
            if not p["files"]:
                ax.text(x + 1.5, y + ch - 9, "empty", fontsize=8, color=MUTED, va="center")
        pdf.savefig(fig)


def page_tidy(pdf, notes):
    """Last page: things to tidy."""
    fig, ax = new_page(f"To tidy ({len(notes)})")
    for i, n in enumerate(notes[:22]):
        ax.text(
            5,
            59 - i * 2.4,
            "•  " + textwrap.shorten(n, 110, placeholder="…"),
            fontsize=10,
            color=WARN,
            va="center",
        )
    if len(notes) > 22:
        ax.text(
            5, 59 - 22 * 2.4, f"and {len(notes) - 22} more", fontsize=10, color=MUTED, va="center"
        )
    pdf.savefig(fig)


def main():
    """Write CODEBASE.pdf, or with --check fail if it is out of date."""
    top, pkgs = collect()
    notes = tidy_notes(pkgs)
    stamp = (
        "map-"
        + hashlib.sha256(json.dumps([top, pkgs, notes], sort_keys=True).encode()).hexdigest()[:16]
    )
    if "--check" in sys.argv:
        if not OUT.exists() or stamp.encode() not in OUT.read_bytes():
            sys.exit("CODEBASE.pdf is out of date: run python scripts/make_codebase_map.py")
        return
    import matplotlib

    matplotlib.use("Agg")
    from matplotlib.backends.backend_pdf import PdfPages

    with PdfPages(
        OUT, metadata={"Title": "Codebase map", "Keywords": stamp, "CreationDate": None}
    ) as pdf:
        page_connections(pdf, top, pkgs)
        pages_packages(pdf, pkgs)
        if notes:
            page_tidy(pdf, notes)
    if "-q" not in sys.argv:
        print(f"wrote {OUT.name} ({len(pkgs)} packages, {len(notes)} things to tidy)")


if __name__ == "__main__":
    main()
