# Shrink a PDF to a hard byte cap — offline agent skill

An agent skill (SKILL.md) that compresses a PDF to a target size such as **100 KB** or **2 MB**
without uploading the file anywhere. Written for the case where a portal, mailbox or API
rejects an attachment for being too large and the document cannot leave the machine.

Pure local: Ghostscript pass first when present, PyMuPDF raster fallback when the cap is tight.

## Install

Copy the skill folder into your agent's skills directory (Claude Code: `~/.claude/skills/`,
or point `--plugin-dir`/skills path at this repo):

```bash
git clone https://github.com/witplay/offline-pdf-compress-skill.git
cp -r offline-pdf-compress-skill ~/.claude/skills/shrink-pdf-to-size
```

Requirements: Python 3.9+, `pymupdf`; optional `ghostscript` (`gs`) for the text-preserving pass.

## Use

```bash
python3 scripts/compress_pdf.py input.pdf --target-kb 100 --out small.pdf --json
```

`--json` returns `{ok, output, strategy, before_bytes, after_bytes, dpi, jpeg_quality, reduction_pct}`.
Exit codes: `0` fits, `2` target unreachable, `3` bad input, `4` missing `gs`.

Strategies: `--prefer balanced` (gs, then raster), `text` (never rasterise), `size` (raster first).

## Measured

| Input | Target | Output | Strategy |
|---|---|---|---|
| 523,941 B, 2 pages, 612×792 | 100 KB | 97,012 B (−81.5%) | raster dpi 96, q35 |
| 643,438 B | 100 KB | 81,392 B (−87.4%) | raster |
| 2,524,612 B, 2 pages, 612×792 | 100 KB | 101,228 B (−96.0%) | raster dpi 72, q55 |

Page count and page geometry are verified after every run, because a shrunk file that lost
pages is worse than a rejected one.

## Limits

- Encrypted PDFs must be decrypted first; passwords are not handled.
- Vector-only documents can raster below readable size — check page 1 by eye.
- Files over 100 pages take a minute or two.

## License

MIT.
