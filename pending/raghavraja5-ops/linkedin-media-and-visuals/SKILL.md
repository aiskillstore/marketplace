---
name: linkedin-media-and-visuals
description: "A standalone 4:5 editorial card and PDF carousel design system for LinkedIn using max 4 visual blocks, zero PPT clutter, headless HTML-to-PNG/PDF rendering, and a mandatory post-render PNG audit."
---

# LinkedIn Media & Visuals (2-Second Editorial Cards)

## 1. The 2-Second Standalone Rule
Write one private sentence before designing: `"A reader who has not opened the post sees ___ and understands ___."`
- **Redacted screenshot / real photo:** best when real evidence exists and is safe to share.
- **Single 4:5 editorial card (`1080×1350`):** best for one comparison, one before/after shift, one quote, or one decision.
- **PDF carousel (`1080×1350` pages):** best for a real multi-step sequence or saveable reference (6–10 slides; never stretch one claim across slides).

## 2. Visual Structure & Hard Bans
Pick the layout that fits the evidence: **Comparison / Before-and-After** (two stacked cards with symmetric badges like `8 NO` vs `6 YES`), **Quote + Context**, **Simple Data Visual** (zero-based bars, verified denominators only), or **Working Artifact / Checklist**.

Hard bans:
- Zero PPT-slide bullet lists, equal-box grids, corporate headers, decorative icons, or AI neon gradients.
- Zero flowchart arrow clutter (`↓`) or redundant micro-labels when card hierarchy already carries the meaning.
- **Max 4 visual blocks** on a single 4:5 card: (1) Header (eyebrow + bold headline), (2) Before/Contrast card, (3) After/Hero card with optional inset quote strip, and (4) Bottom dark anchor bar (`#141413`) with 1–2 plain-English takeaway lines.

## 3. Canvas, Typography & Color
- **Canvas:** Default `1080×1350 px` (4:5 portrait), with all essential content at least `72–80 px` from every edge.
- **Typography:** Headline `76–120 px` (`1.0–1.12` line height), supporting text `36–48 px`, labels/badges `28–32 px`. **28 px is the hard floor** — cut words rather than shrinking type. Keep single cards under 40–50 words.
- **Color:** 3–5 intentional colors with at least `4.5:1` contrast (`7:1` for small labels). Vary palettes across posts so your feed stays fresh.

## 4. Headless HTML-to-PNG / PDF Rendering
Build a self-contained HTML file with inline CSS and local fonts so every pixel renders razor-sharp:

```bash
# Single 4:5 PNG card (1080x1350)
google-chrome --headless --no-sandbox --disable-gpu --hide-scrollbars \
  --force-device-scale-factor=1 --window-size=1080,1350 \
  --virtual-time-budget=3000 \
  --screenshot="$PWD/card.png" "file://$PWD/card.html"

# Multi-page 4:5 PDF carousel (@page { size: 1080px 1350px; margin: 0; })
google-chrome --headless --no-sandbox --disable-gpu \
  --no-pdf-header-footer --virtual-time-budget=3000 \
  --print-to-pdf="$PWD/carousel.pdf" "file://$PWD/carousel.html"
```

## 5. Stealth Hygiene & Post-Render Audit Gate
Never publish a visual without inspecting the actual rendered PNG (or every rasterized PDF page):
1. Verify exact `1080×1350` dimensions, zero text overlap or clipping, loaded fonts, and balanced margins.
2. Check readability at phone width (`~360 px`) without reading the caption.
3. Redact permanently by cropping or replacing pixels (never translucent overlays) and strip metadata.
4. Confirm every badge, count, and quote matches the approved post copy identically.

## Common Failure Modes
- Shrinking body text below `28 px` to cram an essay onto one image, making it unreadable on mobile.
- Putting translucent blur boxes over sensitive names instead of permanently cropping or replacing pixels.
- Designing a visual whose numbers or wording drift slightly from the accompanying post copy.

## Operator Takeaway
Treating LinkedIn visuals as self-contained `1080×1350` HTML editorial cards with a hard 4-block cap and 28 px font floor produces cleaner, more saveable assets than slide tools — and lets you audit and diff every pixel before posting.
