# Explainers

Ideas made visible without footage: steps, diagrams, comparisons, code. Explainers carry more text
than other formats, so they get longer holds.

## E1. Three-step process

**Model:** Opus 5.5 · **Length:** 15 s · **Format:** 16:9, 1920×1080

```text
Make a 15-second 1920x1080 explainer: "How [PROCESS] works in 3 steps".
Frame 0: the title is already on screen at the top.
1-13s: three numbered circles in a row, connected by a line that draws from one to the next.
Step 1 at 1s, step 2 at 5s, step 3 at 9s: each circle pops in (scale 0.6 to 1, no bounce), its
label "[STEP 1]" / "[STEP 2]" / "[STEP 3]" rises in under it, and one short line of detail
fades in under the label: "[DETAIL 1]" / "[DETAIL 2]" / "[DETAIL 3]". The active step is in
[ACCENT HEX]; completed steps turn to a muted grey-blue.
12.4s: all three are complete; a takeaway line "[TAKEAWAY]" lands at the bottom and holds to 15s.
Background [BG HEX], white text, font Inter. No narration. HyperFrames composition, MP4.
```

**Why it works:** about 4 s per step leaves reading time; the connecting line shows sequence
without arrows everywhere.

## E2. Diagram with a moving camera

**Model:** Fable 5.2 recommended (Opus 5.5 works) · **Length:** 15 s · **Format:** 16:9, 1920×1080

```text
Make a 15-second 1920x1080 explainer of how [SYSTEM, e.g. a web request] flows through
[A] -> [B] -> [C] -> [D]. Lay the four nodes out on a wide canvas (about 3200 px wide, inside a
stage element), 800 px apart, each a rounded box with an inline-SVG icon and its name.
The camera (a translate/scale on the stage) starts framed on [A] (visible at 0s), then travels
right to each node in turn at 3s, 6.5s and 10s (smooth ease, 1.2 s moves).
A glowing dot travels along the connector to each node just before the camera arrives, and the
node lights up in [ACCENT HEX] as the dot reaches it. Each node shows one caption line while in
frame: "[CAPTION A]", "[CAPTION B]", "[CAPTION C]", "[CAPTION D]".
11.8-13.2s: the camera pulls back to show all four nodes lit; at 12.4s the title "[ONE-LINE SUMMARY]"
fades in at the top and holds to 15s.
Dark background [BG HEX], font Inter. No narration. HyperFrames composition rendered to MP4.
```

**Why it works:** the camera travels between real positions, so viewers keep a mental map; the
pull-back at the end gives the whole picture.

## E3. Myth vs fact

**Model:** Opus 5.5 · **Length:** 12 s · **Format:** 9:16, 1080×1920

```text
Make a 12-second vertical (1080x1920) "myth vs fact" video about [TOPIC].
Frame 0: a red-tinted card labelled "MYTH" is on screen with the text "[MYTH]".
1.5-2.5s: a thick red strike line draws across the myth text left to right.
3.0-3.6s: the myth card shrinks to 85%, slides down to the lower third and dims to 40% opacity.
3.6-4.4s: a green card labelled "FACT" rises into the upper half with "[FACT]" (snappy, no
bounce); the two cards never overlap.
5.5s: a small source line "Source: [SOURCE]" fades in under the fact card.
Hold to 12s. Background [BG HEX]; myth red #E5484D, fact green #30A46C; font Inter 800 for labels,
Inter 400 for body at 54px or larger. No narration. HyperFrames, MP4.
```

**Why it works:** the myth is readable first, then visibly crossed out; the fact gets 6+ s.
Keeping the cards apart matters: `hyperframes check` fails text that sits under another card.

## E4. Terminal typing

**Model:** Opus 5.5 · **Length:** 10 s · **Format:** 16:9, 1920×1080

```text
Make a 10-second 1920x1080 video of a macOS-style terminal window (dark, three traffic-light dots,
title "[TITLE]") centred on a [BG HEX] background. The window and prompt "$" are visible at 0s.
0.5-3.5s: the command "[COMMAND]" types in character by character at a steady rate (reveal
characters on the timeline with autoAlpha, no setInterval), with a block cursor that follows
(load the mono font with document.fonts.load before measuring its character width, and register
the timeline after that).
3.8s: output lines appear one per 0.3 s: "[OUTPUT LINE 1]", "[OUTPUT LINE 2]", "[OUTPUT LINE 3]",
the last one in green.
6.5-10s: a caption below the window lands: "[CAPTION]"; hold. Cursor blinks with a finite repeat.
Font JetBrains Mono for the terminal, Inter for the caption. No narration. HyperFrames, MP4.
```

**Why it works:** typing on the timeline (not timers) keeps every frame deterministic; output
appears at reading pace.
