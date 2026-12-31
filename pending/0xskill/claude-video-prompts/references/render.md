# Render locally with HyperFrames

The smallest path from a prompt to an MP4 on your own computer. HyperFrames (by HeyGen, open
source under Apache-2.0) loads an HTML page in headless Chrome, seeks it to every frame's time,
captures the frames and encodes them with FFmpeg. Facts checked 2026-11-11 against version 0.9.33:
https://github.com/heygen-com/hyperframes, https://hyperframes.heygen.com/faq,
https://hyperframes.heygen.com/reference/html-schema, https://hyperframes.heygen.com/guides/rendering.

## Requirements (one time)

| Need | Check | Install |
| --- | --- | --- |
| Node.js 22 or newer (the npm package declares `node >= 22`) | `node -v` | https://nodejs.org |
| FFmpeg and FFprobe on PATH | `ffmpeg -version` | macOS `brew install ffmpeg`; Windows `winget install ffmpeg`; Linux: package manager |
| Internet on the first render | | npx fetches `hyperframes`, which downloads a headless Chrome (~200 MB); GSAP and Google Fonts load from their CDNs |

Cost: HyperFrames is free, local rendering needs no account. GSAP is free including commercial
use (https://gsap.com/licensing/). The only cost is your Claude plan. Optional: the CLI sends
anonymous usage data; `npx --yes hyperframes@0.9.33 telemetry disable` turns it off.

## The four steps

1. `mkdir my-video` and copy `assets/starter.html` to `my-video/index.html` (or write the page
   from scratch following the contract below).
2. Write the composition for the prompt.
3. From this skill's folder: `node scripts/render.mjs <path-to>/my-video --quality draft`.
   It runs `hyperframes lint` and `hyperframes check`, renders `renders/final.mp4`, probes it,
   re-encodes the video when the file is over `--max-mb` (the audio is copied as it is), writes
   `renders/final.contact.png` (one frame per second, six across) and, when the project has
   `sound.json`, runs `sound.mjs verify` on the MP4.
4. Look at the contact sheet, fix, then render the final without `--quality draft`.

Without Node scripts you can run the CLI directly from the project folder:
`npx --yes hyperframes@0.9.33 lint`, `… check`, `… render --output final.mp4`.

## The composition contract

```html
<div id="root" data-composition-id="main" data-start="0" data-duration="8"
     data-width="1080" data-height="1920">
  <section id="shot-1" class="clip" data-start="0" data-duration="8" data-track-index="0">…</section>
</div>
<script>
  const tl = gsap.timeline({ paused: true });
  tl.fromTo("#title", { y: 80, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6, ease: "power4.out" }, 0.2);
  window.__timelines = window.__timelines || {};
  window.__timelines.main = tl; // key = data-composition-id
</script>
```

With sound (`references/sound.md`), the composition plays the kit's soundtrack as one clip and
builds its timeline from the cues (`cues.js`, the same data as `cues.json`), so picture, captions
and sound share one set of times:

```html
<div id="root" data-composition-id="main" data-start="0" data-duration="24.6" …>
  <section id="shot-1" class="clip" data-start="0" data-duration="24.6" data-track-index="0">…</section>
  <div id="captions" class="clip captions" data-start="0" data-duration="24.6"
       data-track-index="1" data-track-kind="captions"></div>
  <audio id="soundtrack" class="clip" src="soundtrack.wav" data-start="0" data-duration="24.6"
         data-track-index="2"></audio>
</div>
<script src="cues.js"></script>
<script src="captions.js"></script>
<script>
  const cues = window.SOUND_CUES; // written by sound.mjs voice; a composition may not fetch
  const tl = gsap.timeline({ paused: true });
  const line = (id) => cues.lines.find((l) => l.id === id);
  tl.fromTo("#title", { y: 80, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5 }, line("hook").start);
  Captions.add(tl, cues, "#captions");
  window.__timelines = window.__timelines || {};
  window.__timelines.main = tl;
</script>
```

- `data-duration` is `cues.length`. The `<audio>` needs an `id`; never `play()`, `pause()` or
  seek it from script: HyperFrames plays it in preview and renders it into the MP4 (AAC).
- `assets/captions.js` (copy it next to `index.html`) draws the caption groups with the spoken
  word marked; `data-track-kind="captions"` tells `check` that these lines follow the voice.
- Run `sound.mjs mix` again after the picture is done if effects are tied to picture times.
- Check the mix before a render: `sound.mjs verify soundtrack.wav --project <dir>` runs the same
  loudness, word and caption checks on the soundtrack alone, in seconds.
- A short label that names what you hear ("you hear: train") is not a line to read; if `check`
  calls it `line_unread` at the end of the film, hold it 2 s or more rather than hiding it.

- The root has `data-composition-id`, `data-start="0"`, `data-duration` (seconds),
  `data-width`/`data-height`; the viewport meta and the CSS size match.
- Shots are elements with `class="clip"`, an `id`, `data-start` and `data-duration`. HyperFrames
  shows and hides them; don't fade a `.clip` itself with GSAP, animate its children.
- One GSAP timeline, `paused: true`, tweens at absolute times, registered on `window.__timelines`
  after all tweens are added.
- Use `fromTo()` with both ends. For a second tween on the same element add
  `immediateRender: false`.
- Animate `x`, `y`, `scale`, `rotation`, `opacity`, `clipPath`, SVG `strokeDashoffset`. Never
  `left`, `top`, `width`, `height`, `fontSize`.
- Strokes that draw (chart lines, underlines, rings, icons): give the SVG shape
  `pathLength="1" stroke-dasharray="1 1.2" stroke-dashoffset="1.1"`, then tween
  `strokeDashoffset` from 1.1 to 0 (or to `1 - share` for a partial ring) with `autoRound: false`.
  GSAP rounds pixel values to whole numbers by default, so without `autoRound: false` the stroke
  appears all at once at the halfway point instead of drawing (GSAP 3.15). The gap longer than
  the path keeps a round line cap from painting a dot while the stroke is hidden (lint
  `svg_round_cap_hidden_dash`); drawing starts once the offset passes 1. No `getTotalLength()`
  measuring is needed:

  ```js
  tl.fromTo("#line", { strokeDashoffset: 1.1 },
    { strokeDashoffset: 0, autoRound: false, duration: 1.2, ease: "power2.inOut" }, 0.5);
  ```
- Vertical video for Shorts, Reels and TikTok: nothing that matters (text, captions, faces, the
  subject) in the bottom 20 % or the right 12 % of the frame, where the apps draw their buttons
  and descriptions. Decoration and motion can fill those parts, so the frame never looks empty.
- No `filter: blur()` or SVG `feGaussianBlur`: HyperFrames then captures every frame by
  screenshot, several times slower (`render.mjs` names the line). Soft glows and steam: a
  `radialGradient` fill or a wide stroke at low opacity.
- Nothing time-based outside the timeline: no `Math.random()` (seed a PRNG), no `Date.now()`, no
  `requestAnimationFrame`, no `setInterval`, no CSS `transition`, no `repeat: -1`.
- Canvas and other per-frame drawing: tween a plain object (`{ t: 0 } → { t: duration }`) and
  redraw everything from `t` in `onUpdate`. Never accumulate state from the previous frame.
- Fonts: `@import` Google Fonts with the exact weights you use
  (`…css2?family=Inter:wght@400;800&display=block`). A family with no import and no `@font-face`
  is a lint error unless it is one of the CLI's built-in fonts.
- Text on frame 0: something should already be visible at 0 s (players use it as the thumbnail).
- Text that rises out of a mask (`overflow: hidden`) needs bottom padding on the mask
  (`padding-bottom: 0.14em; margin-bottom: -0.14em`) or descenders get clipped and `check` fails.
- Measuring text (cursor positions, underline widths)? Load the font first with
  `document.fonts.load('400 34px "Font"', text).then(…)` and register the timeline at the end of
  that callback.

## Reading the output

- `lint` errors stop the render: they name the rule (for example `non_deterministic_code`,
  `gsap_non_transform_motion`, `font_family_without_font_face`) and how to fix it.
- `nested_structure_needs_subcomposition` is a warning about the browser editor's timeline rows
  and does not affect the render of a single-file composition.
- `check` craft warnings worth fixing: `first_frame_empty`, `line_unread` (the last line needs
  about 0.5 s + 0.3 s per word, and at least 2 s), `film_silent` (a video meant for social with
  no `<audio>`: add the soundtrack).
- Contrast failures during a full-frame wipe or flash are expected.
- Layout findings are geometry, measured on boxes. Fix the layout when the snapshot shows a real
  problem; when it shows the layout is intended, mark the element and re-run:

  | Finding | What it measured | Intended? Mark the element with |
  | --- | --- | --- |
  | `text_occluded` (error) | text whose box has an opaque element on top of it at some probe point | `data-layout-allow-occlusion` on the text |
  | `container_overflow` (warning) | an element sticking out of a parent with `overflow: hidden` | `data-layout-allow-overflow` on the element |
  | `escaped_container` (warning) | an absolutely positioned element drawn far outside its positioned parent | `data-layout-allow-overflow` on the element |

  Common intended cases: rotated text (a tilted stamp or tag) on top of a card is reported as
  `text_occluded` even when every letter is visible, because the probe grid covers the rotated
  text's upright bounding box and its corners land on the card underneath; screens or chips that
  slide in through a mask report `container_overflow` while they travel; a badge placed off the
  corner of its card on purpose reports `escaped_container`. The same overflow attribute also
  silences that element's `text_box_overflow`. Put the attribute on the one element that is
  meant to do this, never on a shot or the root, so real collisions elsewhere still show.
- `[hyperframes] fonts still loading after 5000 ms, composition scripts run without them: …`
  is printed by the page, not by `check`: before running your script the runtime waits at most
  5 s for the web fonts, then runs it anyway. The renderer embeds the fonts it fetched (the log
  says `Injected deterministic @font-face rules`), so the frames normally use them. It only matters if your script measures text when it starts (underline widths, cursor positions);
  that is what the `document.fonts.load(…)` pattern above is for, because it waits for its own
  font. Otherwise ignore it, and confirm the font on the contact sheet.

## Handy extras

| Want | Command (in the project folder) |
| --- | --- |
| a still at an exact time | `npx --yes hyperframes@0.9.33 snapshot --at 2.5` |
| live preview in the browser | `npx --yes hyperframes@0.9.33 preview` |
| transparent overlay | `… render --format webm --output overlay.webm` (leave html/body unpainted) |
| 60 fps | `… render --fps 60` (only for fast motion; doubles render time) |
| check the machine | `npx --yes hyperframes@0.9.33 doctor` |

## For an agent without this skill

Paste this paragraph above any prompt from the library:

```text
Build the video as a HyperFrames composition: one index.html with a root div
(data-composition-id="main", data-start="0", data-duration, data-width, data-height), shots as
class="clip" elements with id, data-start and data-duration, and one GSAP timeline created with
{ paused: true }, tweens at absolute times using fromTo, registered as window.__timelines.main.
No Math.random, Date.now, requestAnimationFrame, timers or CSS transitions; animate transforms and
opacity only; import Google Fonts with explicit weights. Strokes that draw: pathLength="1",
stroke-dasharray="1 1.2", tween strokeDashoffset 1.1 to 0 with autoRound: false. Then run
npx --yes hyperframes@0.9.33 lint, check and render --output final.mp4 in the project folder and
look at a few frames before you finish. For sound, play one <audio id="soundtrack" class="clip"
src="soundtrack.wav" data-start="0" data-duration="…"> clip; never play() or seek it from script.
```
