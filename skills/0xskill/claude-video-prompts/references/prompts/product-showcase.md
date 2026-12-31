# Product showcase

Launches, features and updates, built from code: CSS phone frames and UI cards instead of footage,
so there is nothing to film. If you have real screenshots, put them in the project's `assets/`
folder and name them in the prompt.

## P1. App feature in a phone

**Model:** Opus 5.5 (Fable 5.2 if the UI is dense) · **Length:** 12 s · **Format:** 9:16, 1080×1920

```text
Make a 12-second vertical (1080x1920) feature video for my app [APP NAME], which [ONE-LINE WHAT IT DOES].
Draw a phone in CSS (rounded rectangle, 9:19.5, thin bezel), centred, 70% of the frame height.
Frame 0: the phone is visible with the app's home screen: a header "[APP NAME]" and three list rows.
0.5-3s: the headline "[FEATURE NAME]" rises in above the phone.
3-6s: a circular cursor dot moves to the second row and taps it (dot shrinks 1 to 0.8 and back);
the screen slides left to a detail view showing "[DETAIL TITLE]" and a big "[METRIC]".
6-9s: two callout chips float out from the phone's edges with "[BENEFIT 1]" and "[BENEFIT 2]".
9-12s: the phone eases back, and "[CTA, e.g. Free on iOS]" fades up; hold.
Colours: background [BG HEX], app accent [ACCENT HEX], UI white; font Inter.
No real screenshots, no narration. Build in HyperFrames, render to MP4.
```

**Why it works:** one action (a tap) proves the feature; callouts arrive after the viewer has
seen the screen, not before.

## P2. Launch announcement

**Model:** Opus 5.5 · **Length:** 15 s · **Format:** 16:9, 1920×1080

```text
Make a 15-second 1920x1080 launch video for [PRODUCT NAME], [CATEGORY, e.g. a privacy-first analytics tool].
0-3s: "Introducing" small, then "[PRODUCT NAME]" huge, rising word by word (snappy). The word
"Introducing" is already visible at 0s.
3-8s: three feature cards slide up in sequence (0.4 s apart) and stay: "[FEATURE 1]",
"[FEATURE 2]", "[FEATURE 3]", each with a simple inline-SVG icon you draw.
8-11s: the cards clear upward; a price line "[PRICE LINE]" lands centred, and the number counts up
from 0 to its value without overshooting.
11-15s: logo lockup: a circle mark in [ACCENT HEX] scales in with slight weight, the product name
next to it, and "[URL]" underneath; hold at least 2.5 s.
Dark background [BG HEX], white text, accent [ACCENT HEX], font Space Grotesk 700 for titles,
Inter for body. No narration. HyperFrames composition rendered to MP4.
```

**Why it works:** the classic launch shape (name → proof → price → sign-off), with a counter that
never shows a false number and a sign-off long enough to read the URL.

**Vertical (9:16) fill**, for Reels, Shorts or TikTok: same beats, timing and copy; change these
parts of the filled prompt:

- first line: "Make a 15-second vertical (1080x1920) launch video for [PRODUCT NAME], …";
- 3-8s: "the three feature cards stack in one centred column, each almost the full width";
- add a layout line: "the product name may break onto two lines; keep all text in the middle of
  the frame, clear of the top and bottom edges and the right edge, where the apps draw their own
  buttons and captions".

This library gives no pixel margins for those areas: check one frame against the app's own
upload preview before posting.

## P3. Before / after split

**Model:** Opus 5.5 · **Length:** 8 s · **Format:** 1:1, 1080×1080

```text
Make an 8-second square (1080x1080) before/after video for [WHAT CHANGED].
Frame 0: the "BEFORE" state fills the frame: [DESCRIBE THE BEFORE, e.g. a cluttered dashboard with
12 grey boxes and red error badges], drawn with HTML/CSS. A "BEFORE" label sits top-left.
1.0-3.0s: a vertical white divider with a round handle wipes from left to right, revealing the
"AFTER" state underneath: [DESCRIBE THE AFTER, e.g. 3 clean cards with green checks].
Use clip-path on the after layer driven by the same timeline as the divider.
3.0-3.6s: the "AFTER" label pops in top-right.
4.0s: a caption bar at the bottom: "[RESULT, e.g. 4x faster setup]"; hold to 8s.
Colours: [BG HEX] background, accent [ACCENT HEX]; font Inter. No images. HyperFrames, MP4.
```

**Why it works:** the wipe is the story; clip-path on the timeline keeps it frame-exact.

## P4. What's new in version X

**Model:** Opus 5.5 · **Length:** 12 s · **Format:** 16:9, 1920×1080

```text
Make a 12-second 1920x1080 changelog video: "What's new in [PRODUCT] [VERSION]".
Frame 0: a version badge "[VERSION]" is already on screen top-left in [ACCENT HEX].
0.2-2s: the title rises in, two lines.
2-9s: three updates, one every 2.3 s, each a row with a simple inline-SVG icon that draws its
stroke in 0.6 s (pathLength=1, stroke-dasharray "1 1.2", strokeDashoffset 1.1 to 0 with
autoRound: false), then the update name in bold and one short line under it:
1) "[UPDATE 1]" - "[DETAIL 1]"  2) "[UPDATE 2]" - "[DETAIL 2]"  3) "[UPDATE 3]" - "[DETAIL 3]".
Rows stay once they land; the newest row's icon is accent, earlier ones turn grey.
9-12s: "Update now - [WHERE]" lands at the bottom; hold.
Light theme: background #F7F7F5, ink #111, accent [ACCENT HEX]; font Inter. No narration. HyperFrames, MP4.
```

**Why it works:** focus moves with the newest row (accent) while earlier rows stay as context.
