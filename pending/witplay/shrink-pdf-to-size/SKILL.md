---
name: shrink-pdf-to-size
description: Shrink any PDF under a hard byte cap (100 KB, 2 MB, 5 MB) with Ghostscript and a PyMuPDF fallback, fully offline. Use when an upload, email attachment, portal form or API rejects a PDF for being too large and the file cannot leave the machine.
---

# Shrink a PDF under a byte cap

Attachment caps are a hard stop. "Print to PDF" and re-saving rarely help, and
online compressors mean uploading the document — often the one thing you cannot
do. This skill shrinks PDFs locally with two passes and reports what it changed.

## When to use

- A form or mailbox refuses a PDF: "must be under 100 KB", "2 MB limit".
- A document must stay on the machine (contracts, IDs, medical records, client files).
- A scanned PDF is 10x larger than its content, or a vector deck is 300 KB of text and lines.

## Run it

```bash
python3 scripts/compress_pdf.py input.pdf --target-kb 100 --out small.pdf --json
```

- `--target-kb` is a ceiling in kilobytes (100 = 102400 bytes).
- `--prefer balanced` (default) tries Ghostscript first, then rasters.
  `text` never rasterises (keeps text selectable, may miss the target).
  `size` rasters immediately, for when the cap matters more than selectable text.
- `--json` returns `{ok, output, strategy, before_bytes, after_bytes, dpi, jpeg_quality, reduction_pct}`.
- Exit `0` fits, `2` target unreachable, `3` bad input, `4` missing `gs`.

## What each pass costs you

| Pass | Keeps | Loses | When it wins |
|---|---|---|---|
| Ghostscript | text, links, vector line art | some image detail | image-heavy scans, mild targets |
| PyMuPDF raster | page geometry, colours | selectable text, links, accessibility tags | vector PDFs and very tight caps |

Always check the output before sending: `--json` gives dpi and quality, which
tells you how degraded it is. Below dpi 96 or quality 45, text in scans starts
to smear — if the file is for reading rather than filing, prefer a larger cap.

## Picking a target

- 100 KB: mailbox inline caps, some government portals. Expect raster output.
- 500 KB – 2 MB: most applicant tracking systems and support desks.
- 5 MB+: usually only a re-save is needed; run with `--prefer text`.

## Verify before you send

```bash
python3 scripts/compress_pdf.py in.pdf --target-kb 100 --out out.pdf --json
python3 -c "import pymupdf;d=pymupdf.open('out.pdf');print(d.page_count,d[0].rect)"
```

Page count and page size must match the original. A shrunk file that lost pages
is worse than one that was rejected.

## Limits

- Encrypted PDFs must be decrypted first (the skill does not handle passwords).
- Vector-only documents (line art, charts) can raster below readable size; check page 1 by eye.
- Multipage files over 100 pages take a minute or two; the probe step keeps it from being worse.
