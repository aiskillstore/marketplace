# Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| exit 2 on a text-only PDF | nothing to downsample | use `--prefer size`; accept raster text |
| output larger than input | source was already compressed | run with `--prefer text`; a re-save is a no-op |
| "ghostscript (gs) not found" | gs absent | `apt-get install ghostscript` (Debian/Ubuntu), `brew install ghostscript` (macOS) |
| JPEG pages look smeared | dpi or quality hit the floor | raise `--target-kb`, or split the PDF and send parts |
| encrypted input error | password-protected | decrypt first: `qpdf --decrypt in.pdf out.pdf` |

## How the probe works

One interior page is rendered at every (dpi, quality) pair, the byte size is
scaled by page count, and only the best predicted candidate is rendered for
real. Documents over 30 pages use a three-by-three grid to keep probing cheap.
