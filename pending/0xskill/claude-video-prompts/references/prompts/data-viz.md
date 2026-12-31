# Data visualisation

Numbers that move. Paste your real data where the brackets are; never let the model invent
numbers. The prompts ask for exact values so the counters and bars land on the truth.

## D1. Ranked bar chart

**Model:** Opus 5.5 · **Length:** 12 s · **Format:** 16:9, 1920×1080

```text
Make a 12-second 1920x1080 animated bar chart titled "[TITLE]" (visible at 0s, top-left).
Data (label: value), already sorted: [LABEL 1]: [VALUE 1]; [LABEL 2]: [VALUE 2];
[LABEL 3]: [VALUE 3]; [LABEL 4]: [VALUE 4]; [LABEL 5]: [VALUE 5]. Unit: "[UNIT]".
Horizontal bars, one row each. 0.5-4.5s: bars grow from zero (scaleX, dramatic ease) 0.25 s apart,
with their numbers counting up to the exact values beside them, no overshoot.
The top bar is [ACCENT HEX], the others muted grey.
5.5s: a callout chip "[INSIGHT]" appears top-right, level with the title, never covering a bar
or a value. Hold to 12s.
Source line "Source: [SOURCE]" small at the bottom from 0s. Background [BG HEX], font Inter.
No narration. HyperFrames composition rendered to MP4.
```

**Why it works:** one accent bar is the story, the counters land on the exact values, and the
source is on screen the whole time.

## D2. Big stat count-up

**Model:** Opus 5.5 · **Length:** 6 s · **Format:** 9:16, 1080×1920

```text
Make a 6-second vertical (1080x1920) stat video. Frame 0: the label "[LABEL]" is on screen, small,
upper third. 0.3-2.3s: a huge number counts from 0 to [VALUE] with the prefix "[PREFIX]" and suffix
"[SUFFIX]", tabular digits, ease out, never overshooting. 2.6s: the context line "[CONTEXT]" rises
in under it. Hold to 6s. Colours: background [BG HEX], number [ACCENT HEX], text white.
Font Archivo Black for the number, Inter for text. No narration. HyperFrames, MP4.
```

**Why it works:** the label on frame 0 tells you what you are about to see; 3+ s hold after landing.

## D3. Line chart that draws

**Model:** Opus 5.5 · **Length:** 10 s · **Format:** 16:9, 1920×1080

```text
Make a 10-second 1920x1080 line chart of [METRIC] by month: [MONTH 1] [V1], [MONTH 2] [V2],
[MONTH 3] [V3], [MONTH 4] [V4], [MONTH 5] [V5], [MONTH 6] [V6].
Title "[TITLE]" and the axis with month labels are visible at 0s.
0.5-4.5s: the line draws left to right through the points as an SVG path (pathLength=1,
stroke-dasharray "1 1.2", strokeDashoffset tweened 1.1 to 0 with autoRound: false, no measuring),
in [ACCENT HEX], 6px, round joins; each point's dot pops as the line reaches it. 4.5-5.5s: a soft area fill under the line fades to 20% opacity.
5.8s: an end label at the last point shows "[V6] [UNIT]" and "[CHANGE, e.g. +214% since Jan]".
Hold to 10s. Background [BG HEX], grid lines 10% white, font Inter. No narration. HyperFrames, MP4.
```

**Why it works:** the path is computed from your numbers before the timeline is built, so the
drawing is exact on every frame.

## D4. Progress ring

**Model:** Opus 5.5 · **Length:** 8 s · **Format:** 1:1, 1080×1080

```text
Make an 8-second square (1080x1080) progress ring for "[GOAL]". Frame 0: an empty grey ring
(stroke 40px, diameter 640px) with the goal name above it. 0.5-3.5s: the ring fills clockwise from
12 o'clock to [PERCENT]% in [ACCENT HEX] (SVG circle, pathLength=1, rotate -90deg,
stroke-dasharray "1 1.2", strokeDashoffset tweened 1.1 to 1 - [PERCENT]/100 with autoRound: false),
while the centre number counts 0 to [PERCENT]% in sync. 3.8s: a line under the ring, "[DETAIL, e.g. 1,240 of
2,000 signups]", fades in. Hold to 8s. Background [BG HEX], font Inter 800. No narration. HyperFrames, MP4.
```

**Why it works:** ring and number share one tween, so they can never disagree.
