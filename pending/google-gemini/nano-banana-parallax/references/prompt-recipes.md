# Prompt Recipes, Style Anchors & Quick Troubleshooting

Keep image prompts **short, concrete, and structurally clear** (`2-3` natural
sentences; avoid camera-jargon soup). Complete your Section 1 spatial plan
before prompting so `z-scene`, `z-mid` / `z-near`, and copy share one harmonious
`16:9` frame.

--------------------------------------------------------------------------------

## 1. Style Anchor Examples (Match the Medium to the Subject)

Derive a 1-sentence **Style Anchor** naming medium, surface feel, palette, and
light direction directly from any reference images or moodboards provided by the
user (or invent one freshly from the brief when no references are given). The
items below are **illustrative examples of how to distill a Style Anchor**, not
a preset menu or rigid guideline to follow:

-   **Bright Commercial / Product Studio:** `"crisp natural-daylight commercial
    photograph on pale limestone and linen, vivid citrus and cobalt accents,
    clean sunlit highlights, subtle shadow depth"`
-   **Natural-Light Documentary Film:** `"35mm documentary photograph in soft
    morning light, weathered oak, warm stoneware, cool slate sky, gentle film
    grain"`
-   **Bold Graphic / Screenprint Illustration:** `"mid-century screenprint and
    gouache poster illustration with crisp flat color blocks, burnt vermilion,
    teal, ochre, and subtle textured paper tooth"`
-   **Modernist Architectural:** `"medium-format architectural photograph in
    crisp overcast light, board-formed concrete, brushed aluminum, rain-slick
    paving, cool silver sky"`
-   **Nocturnal Cinema:** `"cinematic night photograph with warm tungsten pools,
    rain-wet asphalt, deep indigo shadow, and glowing amber interior windows"`
-   **Storybook / Tactile Diorama:** `"hand-painted watercolor and layered
    cut-paper diorama lit by warm side raking light, soft paper edges, deep
    storybook shadows"`

--------------------------------------------------------------------------------

## 2. Example Sightline-Aware Prompt Patterns

Treat the patterns below as **illustrative examples** of how to encode spatial
zones, open copy pockets, and clean foreground silhouettes rather than rigid
scripts to copy verbatim - adapt the wording freely to fit the user's subject,
medium, and references.

### Complete `4K` Base Scene (`z-scene` / `z-far`, pass `--background opaque`)

> `Full-frame edge-to-edge 16:9 [Style Anchor] of [complete far-to-midground
> world, placing the primary focal landmark or subject in its planned open
> region]. Keep [planned copy pocket, e.g. upper-left 50% height / open sky /
> clean wall] generously tall, calm, and free of dark treelines, high horizons,
> or busy detail so typography reads cleanly down to its last line, and keep
> [planned foreground anchor corner/margin] softly understated so a separate
> foreground parallax element can frame the view cleanly.`

*(When lifestyle or documentary scenes include people, prompt for natural skin
texture and varied, candid unposed actions rather than overly glossy stock-photo
smiles or repetitive posed gestures - matching photographic finish to the
subject's genre, whether crisp fashion/wedding portraiture or textured 35mm
documentary.)*

### Edge-Anchored Near-Lens Framing (`z-near` RGBA, pass `--background transparent --ref work/sN_scene_raw.png`)

> `Matching the exact lighting, color temperature, and atmospheric haze of the
> reference image: close-up foreground [native near-lens element] anchored
> strictly along the [confirmed outer corner/margin] and bleeding completely off
> those outer edges of the 16:9 frame, leaving the remaining 72-78% of the frame
> completely empty and transparent so the background sightline stays wide open.
> Crisp natural silhouette, dark ambient shadows, no white rim light, isolated
> on a completely transparent background, RGBA PNG.`

### Grounded Mid-Plane Subject (`z-mid` RGBA, pass `--background transparent --ref work/sN_scene_raw.png`)

> `Matching the exact camera elevation angle, real-world physical scale,
> directional light, and palette of the reference image: a close-up foreground
> [native grounded subject] resting believably off the bottom edge in the
> [confirmed open foreground zone] of the 16:9 frame, keeping its top silhouette
> strictly below [e.g. the lower 35% height] so the upper 65% and open sightline
> stay completely empty and transparent. Realistic perspective and contact
> shadows, no white rim light, RGBA PNG.`

### Cover Foreground Silhouette Over Monumental Title (`z-near` / `z-mid` RGBA, pass `--background transparent --ref work/s1_scene_raw.png`)

> `Matching the exact directional light, haze, and color temperature of the
> reference image: a bold foreground [native architectural frame / archway /
> ridge / product monolith / foliage silhouette] anchored off the bottom or
> outer frame edges of the 16:9 canvas, rising cleanly into the lower-center or
> framing margins so a giant display title sandwiched behind it remains clearly
> readable while partially tucked behind the crisp foreground silhouette. Dark
> ambient shadows, no white rim light, isolated on a completely transparent
> background, RGBA PNG.`

### Window / Aperture Interior Shell (`z-near` RGBA over `z-far`, pass `--background transparent --ref work/sN_scene_raw.png`)

> `Matching the palette and lighting of the reference image: a full-frame 16:9
> view of [interior room / greenhouse frame / doorway / soundhole] bleeding off
> the outer frame edges, with the [window panes / central opening] rendered
> completely empty and transparent so a separate distant world shows cleanly
> through the aperture. Crisp edges, dark interior shadows, no white rim light,
> RGBA PNG.`

### One-Way Physical Transition Wipes (`z-wipe` RGBA, pass `--background transparent` and adjacent scene as `--ref`)

-   **Full-Height Vertical Element (Lateral `Right <-> Left` Pass-Through):**
    `Matching the exact lighting and shadow tones of the reference image: a
    close-up, full-height foreground [native vertical column / trunk / bulkhead
    / stone pier] spanning continuously from the very top edge to the very
    bottom edge across the center 30% of the 16:9 frame, with completely empty
    transparent space on both the left 35% and right 35%. Solid opaque center
    spine, dark natural shadows, no white rim light, RGBA PNG.`
-   **Pillar-Free Horizontal Band (Vertical `Bottom <-> Top` Tilt):** `Matching
    the exact lighting and material palette of the reference image: a close-up,
    full-width horizontal [native ledge / counter slab / crossbeam / parapet]
    spanning continuously from the very left edge to the very right edge across
    the middle 30% height of the 16:9 frame, with completely empty transparent
    space above and below it and zero vertical side pillars. Solid opaque
    material across the full width, crisp top and bottom edges, no white rim
    light, RGBA PNG.`
-   **Symmetrical Parting Doors, Shutters, Curtains, or Foliage:** `Matching the
    directional light of the reference image: symmetrical foreground [native
    paired doors / shutters / curtains / dense foliage] anchored strictly along
    the left 25% and right 25% of the 16:9 frame, bleeding cleanly off the outer
    edges and leaving the center 50% completely empty and transparent. Crisp
    edges, no white rim light, RGBA PNG.`

--------------------------------------------------------------------------------

## 3. Quick Troubleshooting

Symptom                                                                                                               | Fix
:-------------------------------------------------------------------------------------------------------------------- | :--
Last line of body or address text hits a dark treeline, horizon, or `z-mid`/`z-near` prop on `16:9` screens           | Verify `1366x768` alongside `1440x900`, scale display type with `min(vw, dvh)`, tuck `z-mid`/`z-near` further outward, or re-roll `z-scene` with a taller calm pocket. Confirm via `layer_pipeline.mjs check-contrast`.
Muted accent text looks fine on quick glance but fails contrast                                                       | Run `check-contrast` (or `qa_capture.mjs`) on every chapter; switch to deep dark ink or crisp light ink rather than same-hue mid-tones over textured photography.
Foreground layer looks pasted on (wrong camera angle, oversized relative to nearby furniture, or floating over water) | Re-generate `z-mid` / `z-near` explicitly matching `z-scene`'s camera elevation and real-world scale, or rescale/tuck it until the composite reads as a single believable photograph.
Foreground cutout crowds a background landmark or face                                                                | Tuck the corner cutout `12-30%+` further outward past its bled edge, nudge `z-scene` within overscan headroom, mirror with `clean-rgba --flip-x` (when light matches), or relocate `z-mid`/`z-near` to an open opposite corner.
Cutout looks like a floating sticker or duplicates a `z-scene` prop                                                   | Bleed `z-mid`/`z-near` off `1-2` outer borders, keep that zone empty in `z-scene`, pass `--background transparent --ref work/sN_scene_raw.png`, and clamp inward travel so cut borders stay offscreen.
Next scene flashes full-screen for a split second right before a wipe starts                                          | Lock incoming scene activation strictly inside the wipe or closed-door window with zero pre-activation padding, warm-decode offscreen `4K` layers after Beat 0 boots, and verify `start - 0.001` / `start` boundary captures in QA.
Double-exposure ghosting during a wipe                                                                                | Keep both plates at `opacity: 1` and lock `incoming.style.clipPath` inside the solid spine/band (`inspect-alpha` verified) or swap behind closed overlapping doors.
Playwright QA times out waiting for `#screenshot-ready`                                                               | Confirm `app.js` hides `#stage-loader` immediately on `?screenshot=1`, gates readiness on Beat-0 `img.complete && img.naturalWidth > 0` plus `document.fonts.ready`, and sets `document.body.id = "screenshot-ready"`.
