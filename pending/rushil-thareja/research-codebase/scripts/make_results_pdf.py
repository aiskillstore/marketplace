#!/usr/bin/env python3
"""Build experiments/RESULTS.pdf, the single results report, from every run's entry.json.

Each run folder ``experiments/<YYYY-MM-DD-short-name>/`` holds one ``entry.json``::

    {
      "date": "2026-11-23",
      "name": "short-name",
      "answer": "Three sentences or fewer: what was tested, what came out, what it means.",
      "table": {"columns": ["Variant", "Hit@1", "Cost / query"],
                "rows": [["bm25-page", 0.96, "$0"], ["dense-page", 0.973, "$0"]]},
      "notes": ["Hit@1: share of questions with the right document ranked first."],
      "figures": ["figures/recall.png"],
      "run": {"commit": "64dff43", "data": "Synthetic data v1", "model": "...",
              "approval": "...", "estimate": "$2.50", "actual_cost": "$2.28", "wall_time": "27 min"}
    }

``notes``, ``figures``, ``appendix``, ``run`` and ``time`` (UTC ``HH:MM``, orders entries
from the same day) are optional. ``notes`` is a short key printed under the table: what each
row and column means, one plain sentence or two per item. ``appendix`` is a list of
``{"heading": ..., "lines": [...]}`` blocks printed in small type after the figures, for
material a reader must see in full (for example sample clusters). Figures are PNG files inside
the run folder, drawn with
``docs/mono.mplstyle``. The PDF is black and white, newest entry first, and never edited by hand.

Usage: python scripts/make_results_pdf.py          (rewrite RESULTS.pdf; -q for quiet)
       python scripts/make_results_pdf.py --check  (exit 1 if out of date, 2 if an entry is invalid)
"""

from __future__ import annotations

import hashlib
import json
import sys
import textwrap
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
EXPERIMENTS = ROOT / "experiments"
OUT = EXPERIMENTS / "RESULTS.pdf"
STYLE = ROOT / "docs" / "mono.mplstyle"
REQUIRED = ("date", "name", "answer", "table")
MAX_ANSWER_CHARS = 700
MAX_NOTES, MAX_NOTE_CHARS = 12, 300  # the key under a table stays short
MAX_APPENDIX_LINES = 2_000

PAGE_W, PAGE_H = 8.27, 11.69  # A4 portrait, inches
LEFT, RIGHT, TOP, BOTTOM = 0.08, 0.92, 0.94, 0.07
INK, MUTED, RULE = "#000000", "#555555", "#999999"
BODY_PT, TABLE_PT, SMALL_PT = 9.0, 8.0, 7.5
LINE = 0.0165  # height of one body line, as a fraction of the page
ROW = 0.019  # height of one table row


def invalid(errors: list[str]) -> None:
    """Stop with exit code 2 (the Stop hook then shows the reason to the agent)."""
    print("Invalid results entries:\n  " + "\n  ".join(errors), file=sys.stderr)
    sys.exit(2)


def check_entry(entry: dict, run_dir: Path) -> list[str]:
    """Return what is wrong with one entry, or an empty list."""
    folder = run_dir.name
    if not isinstance(entry, dict):
        return [f"{folder}: entry must be a JSON object"]
    missing = [key for key in REQUIRED if not entry.get(key)]
    if missing:
        return [f"{folder}: missing {', '.join(missing)}"]
    errors = []
    if folder != f"{entry['date']}-{entry['name']}":
        errors.append(f"{folder}: folder must be named '<date>-<name>' from the entry")
    if not isinstance(entry["answer"], str):
        return [f"{folder}: answer must be text"]
    if not isinstance(entry.get("run", {}), dict):
        errors.append(f"{folder}: run must be an object")
    if not isinstance(entry["table"], dict):
        return [f"{folder}: table must be an object"]
    if len(entry["answer"]) > MAX_ANSWER_CHARS:
        errors.append(
            f"{folder}: answer over {MAX_ANSWER_CHARS} characters; keep it to 3 sentences"
        )
    table = entry["table"]
    cols, rows = table.get("columns"), table.get("rows")
    if (
        not isinstance(cols, list) or not cols or not isinstance(rows, list) or not rows
        or any(not isinstance(row, list) or len(row) != len(cols) for row in rows)
    ):
        errors.append(f"{folder}: table needs 'columns' and 'rows' of the same width")
    notes = entry.get("notes", [])
    if (
        not isinstance(notes, list)
        or len(notes) > MAX_NOTES
        or any(not isinstance(n, str) or len(n) > MAX_NOTE_CHARS for n in notes)
    ):
        errors.append(
            f"{folder}: notes must be a list of at most {MAX_NOTES} strings "
            f"of {MAX_NOTE_CHARS} characters or fewer"
        )
    figures = entry.get("figures", [])
    if not isinstance(figures, list):
        return [f"{folder}: figures must be a list"]
    for fig in figures:
        if (
            not isinstance(fig, str) or not fig.endswith(".png")
            or not (run_dir / fig).resolve().is_relative_to(run_dir.resolve())
            or not (run_dir / fig).is_file()
        ):
            errors.append(f"{folder}: figure {fig} is not a PNG file in the run folder")
    blocks = entry.get("appendix", [])
    if not isinstance(blocks, list) or any(
        not isinstance(b, dict)
        or not isinstance(b.get("heading"), str)
        or not isinstance(b.get("lines"), list)
        for b in blocks
    ):
        errors.append(f"{folder}: appendix must be a list of {{'heading', 'lines'}} blocks")
    elif sum(len(b["lines"]) for b in blocks) > MAX_APPENDIX_LINES:
        errors.append(f"{folder}: appendix over {MAX_APPENDIX_LINES} lines")
    return errors


def load_entries() -> list[dict]:
    """Read and validate every experiments/*/entry.json, newest first."""
    entries, errors = [], []
    for path in sorted(EXPERIMENTS.glob("*/entry.json")):
        try:
            entry = json.loads(path.read_text())
        except json.JSONDecodeError as exc:
            errors.append(f"{path.parent.name}/entry.json is not valid JSON: {exc}")
            continue
        problems = check_entry(entry, path.parent)
        errors.extend(problems)
        if not problems:
            entry["_dir"] = str(path.parent.relative_to(ROOT))
            entries.append(entry)
    if errors:
        invalid(errors)
    return sorted(entries, key=lambda e: (e["date"], e.get("time", ""), e["name"]), reverse=True)


def stamp_for(entries: list[dict]) -> str:
    """Hash of the entries, their figures and this script, stored in the PDF for --check."""
    digest = hashlib.sha256(json.dumps(entries, sort_keys=True).encode())
    for entry in entries:
        for fig in entry.get("figures", []):
            digest.update((ROOT / entry["_dir"] / fig).read_bytes())
    digest.update(Path(__file__).read_bytes())
    return "results-" + digest.hexdigest()[:16]


def fmt(value: object) -> str:
    """Format one table cell: short floats, thousands separators, a dash for empty."""
    if value is None or value == "":
        return "–"
    if isinstance(value, bool):
        return "yes" if value else "no"
    if isinstance(value, float):
        if abs(value) >= 1000:
            return f"{value:,.0f}"
        return f"{value:.3f}".rstrip("0").rstrip(".")
    if isinstance(value, int):
        return f"{value:,}"
    return str(value)


def clip(text: str, frac: float, size: float) -> str:
    """Cut ``text`` to fit a column ``frac`` of the page wide at ``size`` points."""
    limit = max(4, int(frac * PAGE_W * 72 / (size * 0.62)))
    return text if len(text) <= limit else text[: limit - 1] + "…"


class Writer:
    """Places text, tables and images down A4 pages, starting a new page when one is full."""

    def __init__(self, pdf, plt) -> None:
        self.pdf, self.plt = pdf, plt
        self.fig, self.y, self.page = None, TOP, 0

    def new_page(self) -> None:
        """Finish the current page (with its footer) and start a blank one."""
        self.finish()
        self.page += 1
        self.fig = self.plt.figure(figsize=(PAGE_W, PAGE_H))
        self.y = TOP

    def finish(self) -> None:
        """Write the footer and save the current page, if there is one."""
        if self.fig is None:
            return
        self.fig.text(
            LEFT,
            0.035,
            "Experiment results · generated, do not edit",
            size=SMALL_PT,
            color=MUTED,
        )
        self.fig.text(RIGHT, 0.035, str(self.page), size=SMALL_PT, color=MUTED, ha="right")
        self.pdf.savefig(self.fig)
        self.plt.close(self.fig)
        self.fig = None

    def need(self, height: float) -> None:
        """Start a new page unless ``height`` still fits on this one."""
        if self.fig is None or self.y - height < BOTTOM:
            self.new_page()

    def rule(self, weight: float = 0.6, color: str = INK) -> None:
        """Draw a horizontal line across the text width."""
        self.fig.add_artist(
            self.plt.Line2D([LEFT, RIGHT], [self.y, self.y], lw=weight, color=color)
        )

    def text(
        self,
        text: str,
        size: float = BODY_PT,
        weight: str = "normal",
        color: str = INK,
        width: int = 100,
    ) -> None:
        """Write wrapped text, keeping all its lines on one page."""
        lines = textwrap.wrap(text, width) or [""]
        step = LINE * size / BODY_PT
        self.need(step * len(lines) + 0.004)
        for line in lines:
            self.fig.text(LEFT, self.y, line, size=size, weight=weight, color=color, va="top")
            self.y -= step
        self.y -= 0.004

    def table(self, columns: list[str], rows: list[list[object]]) -> None:
        """Draw a ruled table (top rule, header, mid rule, rows, bottom rule)."""
        cells = [[fmt(v) for v in row] for row in rows]
        widths = [max(len(str(c)), *(len(r[i]) for r in cells), 4) for i, c in enumerate(columns)]
        widths = [min(w, 40) for w in widths]
        total = sum(widths)
        fracs = [(RIGHT - LEFT) * w / total for w in widths]
        xs = [LEFT + sum(fracs[:i]) for i in range(len(fracs))]

        def header() -> None:
            self.rule(0.9)
            self.y -= 0.004
            for x, frac, col in zip(xs, fracs, columns, strict=True):
                self.fig.text(
                    x,
                    self.y,
                    clip(str(col), frac, TABLE_PT),
                    size=TABLE_PT,
                    weight="bold",
                    va="top",
                )
            self.y -= ROW
            self.rule(0.5)
            self.y -= 0.004

        self.need(ROW * 3)
        header()
        for row in cells:
            if self.y - ROW < BOTTOM:
                self.rule(0.9)
                self.new_page()
                header()
            for x, frac, cell in zip(xs, fracs, row, strict=True):
                self.fig.text(x, self.y, clip(cell, frac, TABLE_PT), size=TABLE_PT, va="top")
            self.y -= ROW
        self.rule(0.9)
        self.y -= 0.012

    def image(self, path: Path) -> None:
        """Place a PNG at most 85% of the text width and 40% of the page high."""
        img = self.plt.imread(path)
        w_frac = (RIGHT - LEFT) * 0.85
        h_frac = w_frac * PAGE_W * img.shape[0] / img.shape[1] / PAGE_H
        if h_frac > 0.4:
            w_frac, h_frac = w_frac * 0.4 / h_frac, 0.4
        self.need(h_frac + 0.01)
        ax = self.fig.add_axes([LEFT, self.y - h_frac, w_frac, h_frac])
        ax.imshow(img)
        ax.axis("off")
        self.y -= h_frac + 0.012


def write_pdf(entries: list[dict], stamp: str) -> None:
    """Render the index and every entry, newest first, into RESULTS.pdf."""
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from matplotlib.backends.backend_pdf import PdfPages

    plt.style.use(STYLE)
    plt.rcParams["text.parse_math"] = False  # "$2.50" is money, not maths
    meta = {"Title": "Experiment results", "Keywords": stamp, "CreationDate": None}
    with PdfPages(OUT, metadata=meta) as pdf:
        w = Writer(pdf, plt)
        w.new_page()
        w.text("Experiment results", size=18, weight="bold")
        w.text(
            f"{len(entries)} experiment{'' if len(entries) == 1 else 's'}, newest first. "
            "Built from experiments/*/entry.json by scripts/make_results_pdf.py.",
            size=SMALL_PT,
            color=MUTED,
        )
        w.y -= 0.01
        if not entries:
            w.text("No results yet.")
        else:
            index = [[e["date"], e["name"], e["answer"].split(". ")[0]] for e in entries]
            w.table(["Date", "Experiment", "Answer"], index)
        for entry in entries:
            w.need(0.12)
            w.y -= 0.01
            w.rule(1.4)
            w.y -= 0.008
            w.text(f"{entry['date']}  ·  {entry['name']}", size=12, weight="bold")
            w.text(entry["answer"])
            w.y -= 0.004
            w.table(entry["table"]["columns"], entry["table"]["rows"])
            for note in entry.get("notes", []):
                w.text(f"·  {note}", size=SMALL_PT, width=125)
            for fig in entry.get("figures", []):
                w.image(ROOT / entry["_dir"] / fig)
            for block in entry.get("appendix", []):
                w.y -= 0.006
                w.text(block["heading"], size=SMALL_PT + 1, weight="bold", width=110)
                for line in block["lines"]:
                    w.text(line, size=SMALL_PT, width=125)
            facts = " · ".join(
                f"{k.replace('_', ' ')}: {v}" for k, v in entry.get("run", {}).items()
            )
            w.text(
                f"Run: {facts}  ·  folder: {entry['_dir']}/", size=SMALL_PT, color=MUTED, width=125
            )
        w.finish()


def main() -> None:
    """Write RESULTS.pdf, or with --check fail if it is out of date."""
    entries = load_entries()
    stamp = stamp_for(entries)
    if "--check" in sys.argv:
        if not OUT.exists() or stamp.encode() not in OUT.read_bytes():
            sys.exit(
                "experiments/RESULTS.pdf is out of date: run python scripts/make_results_pdf.py"
            )
        return
    write_pdf(entries, stamp)
    if "-q" not in sys.argv:
        print(f"wrote {OUT.relative_to(ROOT)} ({len(entries)} experiments)")


if __name__ == "__main__":
    main()
