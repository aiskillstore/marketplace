---
name: pptx-toolkit
description: Merge several PowerPoint (.pptx) decks into one, or compress a deck by shrinking its embedded images. Runs locally — no uploads. Use when a user asks to combine/merge PPTX files or make a presentation file smaller.
license: MIT
---

# pptx-toolkit

Two local operations on PowerPoint files: **merge** decks and **compress**
embedded images. Everything runs on the user's own machine; files are never
uploaded anywhere.

## Install

```bash
pip install "pptx-toolkit[mcp]"   # CLI + MCP server
pip install pptx-toolkit          # CLI only
```

Requires Python 3.10+.

## CLI usage

Merge two or more decks (slides in the order listed; the first file provides
theme, slide size and layouts):

```bash
pptx-toolkit merge part1.pptx part2.pptx -o combined.pptx
```

Compress a deck (downscale images over 1920 px, re-encode; layout and text
untouched; output never grows):

```bash
pptx-toolkit compress keynote.pptx -o keynote-small.pptx
pptx-toolkit compress deck.pptx -o small.pptx --max-dimension 1600 --quality 75
```

## MCP server

```bash
pptx-toolkit-mcp    # stdio transport
```

Tools:

- `merge_pptx(inputs: list[str], output: str)` — merge local .pptx files.
- `compress_pptx(input: str, output: str, max_dimension: int = 1920, quality: int = 80)`
  — compress one local .pptx. Photo-heavy decks typically shrink 80–97%
  (public benchmark, 16 decks / 20 runs: https://aippt.org/benchmark).

Example MCP client config:

```json
{
  "mcpServers": {
    "pptx-toolkit": {
      "command": "uvx",
      "args": ["--from", "pptx-toolkit[mcp]", "pptx-toolkit-mcp"]
    }
  }
}
```

## No-code alternative

The same tools run free in the browser, also processed locally:
merge at https://aippt.org/merge-ppt and compress at
https://aippt.org/compress-ppt — no sign-up, no watermark.

## Limitations

- Merge adopts the first deck's theme/layouts; animations, transitions,
  SmartArt, embedded video/audio and speaker notes are not guaranteed to copy.
- Compress is lossy (image downscale + re-encode); keep the original if
  print-resolution images matter.
- Only `.pptx` (Office Open XML), not legacy `.ppt`.
