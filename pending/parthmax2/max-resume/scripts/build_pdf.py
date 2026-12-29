#!/usr/bin/env python3
"""Compile a .tex resume to PDF and report the page count.

Usage: python build_pdf.py resume.tex [--engine tectonic|xelatex|pdflatex|lualatex] [--max-pages 1]

Looks for an engine on PATH (tectonic first, since it is a single binary that
fetches only the packages a document uses). Exits 2 if no engine is found,
3 if compilation fails, 4 if the PDF exceeds --max-pages.
"""
import argparse, os, re, shutil, subprocess, sys
from pathlib import Path

ENGINES = ["tectonic", "xelatex", "pdflatex", "lualatex"]


def find_engine(preferred=None, extra_dirs=()):
    names = [preferred] if preferred else ENGINES
    for name in names:
        path = shutil.which(name)
        if path:
            return name, path
        for d in extra_dirs:
            for cand in (Path(d) / name, Path(d) / f"{name}.exe"):
                if cand.exists():
                    return name, str(cand)
    return None, None


def page_count(pdf: Path) -> int:
    try:
        from pypdf import PdfReader  # type: ignore
        return len(PdfReader(str(pdf)).pages)
    except Exception:
        data = pdf.read_bytes()
        m = re.findall(rb"/Type\s*/Pages\b[^>]*?/Count\s+(\d+)", data)
        if m:
            return max(int(x) for x in m)
        return len(re.findall(rb"/Type\s*/Page\b(?!s)", data))


try:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("tex")
    ap.add_argument("--engine")
    ap.add_argument("--max-pages", type=int, default=1)
    ap.add_argument("--search-dir", action="append", default=[],
                    help="extra folder to look for an engine binary (e.g. where tectonic.exe was downloaded)")
    a = ap.parse_args()

    tex = Path(a.tex).resolve()
    if not tex.exists():
        sys.exit(f"not found: {tex}")
    name, path = find_engine(a.engine, a.search_dir + [str(tex.parent)])
    if not path:
        print("No LaTeX engine found. Install one of: tectonic (recommended, single binary: "
              "https://tectonic-typesetting.github.io), MiKTeX, or TeX Live. Then rerun, or pass --search-dir.")
        sys.exit(2)

    if name == "tectonic":
        cmd = [path, "-X", "compile", str(tex)]
    else:
        cmd = [path, "-interaction=nonstopmode", "-halt-on-error", str(tex)]
    r = subprocess.run(cmd, cwd=tex.parent, capture_output=True, text=True)
    pdf = tex.with_suffix(".pdf")
    if r.returncode != 0 or not pdf.exists():
        tail = "\n".join((r.stdout + r.stderr).splitlines()[-25:])
        print(f"Compilation failed with {name}:\n{tail}")
        sys.exit(3)

    warnings = [l for l in (r.stdout + r.stderr).splitlines() if "Overfull" in l]
    n = page_count(pdf)
    print(f"engine: {name}\npdf: {pdf}\npages: {n}")
    if warnings:
        print(f"overfull boxes: {len(warnings)} (text may run into the margin)")
    if n > a.max_pages:
        print(f"OVER LIMIT: {n} pages > {a.max_pages}. Cut content; don't shrink the font below 10pt.")
        sys.exit(4)


if __name__ == "__main__":
    main()
