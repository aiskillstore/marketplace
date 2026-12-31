# Test log

Every prompt in the library was run with Claude Opus 5.5 (`claude-opus-5-5`) in Claude Code: the
first 20 on 2026-11-13 and 2026-11-14 as below, the creator prompts C1–C3 on 2026-12-17 (their own
section further down). The first 20 were run with example values in the brackets, built as a HyperFrames 0.9.33
composition and rendered with `scripts/render.mjs --quality draft` (lint, browser check, render,
contact sheet) on an Apple M1 Max. "Pass" means: no lint errors, `hyperframes check` passed, the
MP4 has the requested size and length, and the contact sheet matches the beats of the prompt.
Where a first run failed, the prompt text was corrected and the corrected prompt was re-run; the
library holds the corrected version.

| ID | Result | Output | Draft render | What the test taught (already in the prompt) |
| --- | --- | --- | --- | --- |
| K1 | pass | 1080×1920, 7 s, 0.2 MB | 16 s | handle on frame 0 gives a real thumbnail |
| K2 | pass | 1920×1080, 10 s, 0.2 MB | 14 s | three lines + attribution need the 5 s hold |
| K3 | pass after fix | 1080×1920, 10 s, 0.2 MB | 13 s | masks clipped descenders (y, p) and `check` failed: give a mask bottom padding (`padding-bottom: 0.14em; margin-bottom: -0.14em`) |
| K4 | pass | 1080×1080, 8 s, 0.2 MB | 11 s | one timed clip per beat keeps the cut frame-exact |
| P1 | pass | 1080×1920, 12 s, 0.4 MB | 11 s | the sliding screens report `container_overflow` warnings: expected, or add `data-layout-allow-overflow` to the views |
| P2 | pass | 1920×1080, 15 s, 0.4 MB | 14 s | count the price up, never overshoot |
| P3 | pass | 1080×1080, 8 s, 0.1 MB | 15 s | clip-path wipe and divider share one timeline position |
| P4 | pass after fix | 1920×1080, 12 s, 0.3 MB | 14 s | icons drawn with `pathLength="1"`, no measuring; on 2026-11-15 frame checks showed the strokes popping in whole at the halfway point (GSAP rounds the dash offset to 0 or 1): the stroke recipe in `render.md` (`autoRound: false`, gap longer than the path) fixes it |
| E1 | pass after fix | 1920×1080, 15 s, 0.3 MB | 10 s | takeaway at 13 s held under 2 s (`line_unread`); it now lands at 12.4 s |
| E2 | pass after fix | 1920×1080, 15 s, 1.4 MB | 11 s | same: summary now lands at 12.4 s; camera = one translate/scale on a stage element |
| E3 | pass after fix | 1080×1920, 12 s, 0.4 MB | 14 s | the fact card covering the myth failed `check` (`text_occluded`); cards now never overlap |
| E4 | pass after fix | 1920×1080, 10 s, 0.2 MB | 30 s | cursor position measured before the mono font loaded; load it with `document.fonts.load`, register the timeline after |
| D1 | pass after fix | 1920×1080, 12 s, 0.2 MB | 23 s | the callout covered the top value (`text_occluded`); it now sits level with the title |
| D2 | pass | 1080×1920, 6 s, 0.4 MB | 12 s | label on frame 0, 3.4 s hold after landing |
| D3 | pass | 1920×1080, 10 s, 0.2 MB | 25 s | path built from the data before the timeline; points pop as the line reaches them |
| D4 | pass | 1080×1080, 8 s, 0.1 MB | 19 s | at 0 % a round line cap showed a dot at 12 o'clock; the stroke recipe in `render.md` (gap longer than the path) hides it |
| G1 | pass | 1920×1080, 10 s, 11.7 MB | 11 s | 1,200 moving dots compress poorly (11.7 MB for 10 s); fewer particles or a shorter clip if the file must be small |
| G2 | pass | 1080×1080, 8 s, 2.1 MB | 5 s | rotating squares by 90° makes the last frame equal the first: a clean loop |
| G3 | pass after fix | 1080×1920, 10 s, 1.7 MB | 16 s | the title over the shapes failed the contrast check; the prompt now asks for a solid band under the text |
| G4 | pass | 1080×1080, 10 s, 0.6 MB | 12 s | 48 bars updated from a pure function of t stay deterministic |

### Creator prompts with sound

C1–C3 were run with Claude Opus 5.5 (`claude-opus-5-5`) in Claude Code on 2026-12-17 on an Apple
M4, through the sound kit (`sound.mjs voice`, `mix`) and `scripts/render.mjs`, which also ran
`sound.mjs verify` on the MP4. "Pass" here also means: every script word heard, caption words
within 0.15 s of the voice, -14 LUFS ± 1 and true peak at most -1 dBTP.

| ID | Result | Output | Draft render | What the test taught (already in the prompt or the skill) |
| --- | --- | --- | --- | --- |
| C1 | pass after fix | 1080×1920, 30 s, 10.9 MB | 19 s | captions drew nothing (a clip of height 0) and then sat at the top (`.clip { inset: 0 }`): fixed in `assets/captions.js`; "clip's" is heard as "clip", so the line was rewritten |
| C2 | pass after fix | 1080×1920, 21 s, 3.5 MB | 18 s | a whoosh on the cut hid the next line's first word and a one-syllable "it." before the gap went unheard: whooshes now lead the cut by 0.25 s and TURN ends on a phrase; the voice said the founder's name wrong, so the name went on screen as a label |
| C3 | pass after fix | 1080×1920, 22 s, 1.8 MB | 19 s | the dim "?" in the empty slots failed the contrast check (1.85:1); the prompt now asks for placeholders that pass it |

The first render on a machine takes longer (it downloads the CLI, a headless Chrome and the
fonts). Final renders at the default quality take roughly 1.5–2× the draft times above.

Fable 5.2 runs: see the examples published with this skill; the library marks E2 and G1 as the
prompts where Fable 5.2 is most likely to be worth its higher price.
