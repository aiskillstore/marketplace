"""MCP stdio server exposing pptx-toolkit's merge and compress as tools.

Run it with::

    pptx-toolkit-mcp          # console script (needs the [mcp] extra)
    python -m pptx_toolkit.mcp_server

Everything runs locally on the caller's own files: no uploads, no network
calls, no account. The same operations are available without code in the
browser at https://aippt.org/merge-ppt and https://aippt.org/compress-ppt
(also processed locally there).
"""

from __future__ import annotations

import os

from mcp.server.fastmcp import FastMCP

from .compress import compress_presentation
from .merge import merge_presentations

mcp = FastMCP("pptx-toolkit")


def _check_pptx(path: str) -> None:
    if not os.path.isfile(path):
        raise ValueError(f"input file not found: {path}")
    if not path.lower().endswith(".pptx"):
        raise ValueError(f"not a .pptx file: {path}")


@mcp.tool()
def merge_pptx(inputs: list[str], output: str) -> str:
    """Merge two or more local .pptx files into one deck, in the order given.

    Runs entirely locally; files are never uploaded. The first file provides
    the theme, slide size and master layouts for the combined deck. Text,
    shapes, tables and pictures are carried over; animations, SmartArt and
    embedded media are not guaranteed to copy.
    """
    if len(inputs) < 2:
        raise ValueError("merge needs at least two input .pptx files")
    for path in inputs:
        _check_pptx(path)
    total = merge_presentations(inputs, output)
    size_mb = os.path.getsize(output) / (1024 * 1024)
    return f"Merged {len(inputs)} files ({total} slides) -> {output} ({size_mb:.1f} MB)"


@mcp.tool()
def compress_pptx(
    input: str,
    output: str,
    max_dimension: int = 1920,
    quality: int = 80,
) -> str:
    """Compress a local .pptx by downscaling and re-encoding embedded images.

    Runs entirely locally; the file is never uploaded. Images wider or taller
    than max_dimension pixels are downscaled (never enlarged) and re-encoded
    at the given JPEG quality (1-95). Layout, text and slide order are never
    touched, and the output is never larger than the input. Photo-heavy decks
    typically shrink by 80-97% (public benchmark, 16 decks / 20 runs:
    https://aippt.org/benchmark).
    """
    _check_pptx(input)
    if not 1 <= quality <= 95:
        raise ValueError("quality must be between 1 and 95")
    before, after, count = compress_presentation(
        input, output, max_dimension=max_dimension, quality=quality
    )
    saved = before - after
    pct = (saved / before * 100) if before else 0.0
    return (
        f"Re-encoded {count} image(s): {before / (1024 * 1024):.1f} MB -> "
        f"{after / (1024 * 1024):.1f} MB (saved {pct:.1f}%) -> {output}"
    )


def main() -> None:
    mcp.run(transport="stdio")


if __name__ == "__main__":
    main()
