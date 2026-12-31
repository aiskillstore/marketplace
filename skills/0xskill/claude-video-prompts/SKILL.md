---
name: claude-video-prompts
description: A library of 23 tested prompts for making short videos with Claude (Opus 5.5 or Fable 5.2) by writing code - kinetic typography, product showcases, explainers, data visualisation, generative art and creator videos with a voice - each with the model and length it suits, plus the smallest local render path with HyperFrames (HTML + GSAP to MP4, free, runs on your computer) and a local sound kit (a free voice, synced captions, music and effects made in code). Use it whenever someone wants Claude to make a video, an animated clip, a motion graphic, an animated chart or a social video for Shorts, Reels or TikTok from code, asks for a video prompt or a prompt for Opus or Fable, or wants to render an HTML animation to MP4, even if they do not name HyperFrames. Picks and fills the right prompt, builds the composition, adds voice, captions and sound when the video is meant for social, renders the MP4 and explains how to iterate.
license: Proprietary. Licensed under the 0xskill terms at https://0xskill.com/terms
compatibility: Rendering needs Node.js 22+, FFmpeg on PATH, a shell and network access on the first run. The local voice also needs Python 3.10-3.13 and a one-time download (about 170 MB of packages, then about 340 MB of model), which the agent asks about first; without it, the user's own recording works. The prompts themselves work in any agent that can write files.
metadata:
  version: "1.2.1"
  updated: "2026-12-31"
---

# Claude video prompts

Short videos made by writing code: Claude writes an HTML page whose animation is a GSAP
timeline, and HyperFrames renders it to MP4 frame by frame on the user's computer. This skill is
a library of 23 prompts that have each been run and rendered, a guide to writing your own, the
minimal render path, and a sound kit for a voice, captions, music and effects.

Reply in the language the user writes in. On-screen copy follows the user's words; if they give
copy in another language, keep it as given.

## When the user wants a video

1. **Find the closest prompt** in the index below and open its file in `references/prompts/`.
   If nothing fits, write one with the anatomy in "Write your own prompt".
2. **Fill every `[BRACKET]`** from what the user told you: their copy, numbers, brand colours,
   handle, product. Never invent statistics, quotes, customer names or prices; if they are
   missing, ask once, or use visible placeholders and say so. If facts the user gives contradict
   each other (a weekday that doesn't match the date, two prices for one item), put their words
   on screen exactly as given, don't correct them silently, and name the conflict in your reply
   so they can fix it before posting. Choose colours and fonts yourself if the user has none, and
   state the choice.
3. **Show the filled prompt** to the user in a `text` block: the filled prompt, not the bracket
   template. Put everything that changes from one video to the next (on-screen copy, numbers,
   dates, prices, URL) in one `Copy:` block at the top, each line quoted under a short name, and
   have the beats refer to those names; reusing the prompt then means editing only that block.
   Then carry it out yourself: make a project folder, start from `assets/starter.html`, follow
   the contract in `references/render.md`.
4. **Sound.** A video for Shorts, Reels, TikTok, YouTube or a launch gets a voice, captions, a
   music bed and effects; overlays, charts for slides, loops and "silent" requests do not. Say
   which in one line; don't ask. Write the lines in `<project>/sound.json`, run
   `node scripts/sound.mjs voice <project>`, cut the picture to the line and word times in
   `cues.json`, show captions with `assets/captions.js`, run `node scripts/sound.mjs mix <project>`
   and play `soundtrack.wav` from an `<audio>` clip. Writing for the ear, every field, the checks:
   `references/sound.md`.
5. **Render**: `node scripts/render.mjs <project> --quality draft`. Fix every lint error. Open
   the contact sheet (one frame per second) and check it against the prompt: is frame 0
   non-empty, did every line land and stay readable, did numbers stop on the exact values, is
   nothing that matters in the bottom 20 % or the right 12 % of a vertical frame? With
   `sound.json`, the render also runs the sound checks: fix what they report.
6. **Final render** without `--quality draft` (`--max-mb 12` when the upload has a limit; a
   bigger file is re-encoded to fit), then deliver: the MP4 path, its length, size and format,
   the contact sheet, the filled prompt, the sound check table, and "Next steps" (how to change
   copy and re-render, which fix phrases to use, when to switch model).

If `render.mjs` reports a missing Node 22+ or FFmpeg, stop and give the install line from
`references/render.md`; don't try to render another way.

## The library

| ID | Prompt | Model | Length | Format | File |
| --- | --- | --- | --- | --- | --- |
| K1 | Word-by-word hook | Opus 5.5 | 7 s | 9:16 | `prompts/kinetic-typography.md` |
| K2 | Quote card, line by line | Opus 5.5 | 10 s | 16:9 | `prompts/kinetic-typography.md` |
| K3 | Numbered list title | Opus 5.5 | 10 s | 9:16 | `prompts/kinetic-typography.md` |
| K4 | Beat-grid text cut (120 BPM) | Opus 5.5 | 8 s | 1:1 | `prompts/kinetic-typography.md` |
| P1 | App feature in a CSS phone | Opus 5.5 / Fable 5.2 for dense UI | 12 s | 9:16 | `prompts/product-showcase.md` |
| P2 | Launch announcement | Opus 5.5 | 15 s | 16:9 or 9:16 | `prompts/product-showcase.md` |
| P3 | Before / after split | Opus 5.5 | 8 s | 1:1 | `prompts/product-showcase.md` |
| P4 | What's new in version X | Opus 5.5 | 12 s | 16:9 | `prompts/product-showcase.md` |
| E1 | Three-step process | Opus 5.5 | 15 s | 16:9 | `prompts/explainer.md` |
| E2 | Diagram with a moving camera | Fable 5.2 recommended | 15 s | 16:9 | `prompts/explainer.md` |
| E3 | Myth vs fact | Opus 5.5 | 12 s | 9:16 | `prompts/explainer.md` |
| E4 | Terminal typing | Opus 5.5 | 10 s | 16:9 | `prompts/explainer.md` |
| D1 | Ranked bar chart | Opus 5.5 | 12 s | 16:9 | `prompts/data-viz.md` |
| D2 | Big stat count-up | Opus 5.5 | 6 s | 9:16 | `prompts/data-viz.md` |
| D3 | Line chart that draws | Opus 5.5 | 10 s | 16:9 | `prompts/data-viz.md` |
| D4 | Progress ring | Opus 5.5 | 8 s | 1:1 | `prompts/data-viz.md` |
| G1 | Seeded particle field | Fable 5.2 recommended | 10 s | 16:9 | `prompts/generative-art.md` |
| G2 | Seamless geometric loop | Opus 5.5 | 8 s | 1:1 | `prompts/generative-art.md` |
| G3 | Generative poster | Opus 5.5 | 10 s | 9:16 | `prompts/generative-art.md` |
| G4 | Sine-wave visualiser | Opus 5.5 | 10 s | 1:1 | `prompts/generative-art.md` |
| C1 | A trick shown and heard | Opus 5.5 | 25-30 s | 9:16 | `prompts/creator.md` |
| C2 | A short true story | Opus 5.5 | 20-30 s | 9:16 | `prompts/creator.md` |
| C3 | Ranked list, 3 to 1 | Opus 5.5 | 20-30 s | 9:16 | `prompts/creator.md` |

The C prompts are creator videos with a voice, captions and sound; the others are motion pieces
that are silent unless step 4 adds sound.

How each one was tested, and what to watch for, is in `references/tested.md`. Model facts
(release dates, ids, prices) and when Fable 5.2 is worth it: `references/models.md`.

## Write your own prompt

A prompt that renders well on the first try names seven things. Missing any of them is where
results drift.

1. **Format and length**: "a 10-second vertical (1080x1920, 30 fps) video". Motion pieces live
   under 30 s; past that, split into several videos.
2. **Beats with timestamps**: "0.2-3.0s: …, 3.0-7.0s: …". Seconds, not "then" and "after".
   With a voice, the voice sets the timing: tie each beat to its line ("while HOOK is said: …",
   "on the word 'J-cut': …") and take the seconds from `cues.json` after `sound.mjs voice`.
3. **Exact copy in quotes**: every word that appears on screen. Unquoted copy gets paraphrased.
4. **Look**: hex colours (background, text, one accent) and a named Google Font with weight.
5. **Motion words**: snappy (power4.out), smooth (power2.out), dramatic (expo.out), dreamy
   (sine.inOut), "no bounce" for text and numbers, "lands and holds still".
6. **Constraints**: "no images", "frame 0 already shows …", for generative work "seed every
   random value; compute positions from t", and "build it in HyperFrames and render to MP4".
7. **Sound**: the spoken lines in quotes (short, said to "you"), the voice ("af_heart at 1.1"), a
   music bed and when it rises or stops, an effect on the cuts, the moments left silent so a
   sound can be heard, and the scene sounds; or "silent" for an overlay, a slide chart or a loop.

Counter-example, and why it fails:

```text
Make a cool animated intro for my channel with some nice effects.
```

No length, size, copy, colours or timing: the model guesses all of them, usually 5 s of centred
text fading in and out on a gradient, with an empty first frame.

Reading time: hold each line about 0.5 s + 0.3 s per word after it lands, and the last line at
least 2 s. That is also what `hyperframes check` asks for.

## Iterate with fix phrases

Watch the draft once, then ask for one change at a time, with a timestamp when you can:

| You see | Say |
| --- | --- |
| everything too fast | "Slow every move to 0.7x; keep the holds." |
| text keeps drifting after it appears | "Land the titles, then hold them still." |
| it feels like slides | "Overlap the entrances by 0.15 s instead of queueing them." |
| bouncy, cheap | "No bounce on text or numbers; use power3.out." |
| a jump at a cut | "There is a jump at 4.2s; match positions on both sides." |
| empty first frame | "Have [element] already on screen at 0s." |
| wrong font | "Import [Font] with weights [x;y] from Google Fonts and use it for [element]." |
| a line sounds flat | "Rewrite LINE 3 shorter, as a question, and run voice again." |
| music fights the voice | "Music gain -3 dB, and quiet the bed under the reveal." |

## Files

- `references/prompts/*.md`: the 23 prompts, by category, with fill-in notes and why each works.
- `references/tested.md`: test log per prompt (model, date, render result, notes).
- `references/render.md`: requirements, the four steps, the composition contract, a paste-in
  paragraph for agents without this skill.
- `references/models.md`: Opus 5.5 and Fable 5.2 facts with sources, and how to choose.
- `references/sound.md`: when a video gets sound, writing for the ear, `sound.json`, `cues.json`,
  music beds, effects, scene sound, captions, voices and rights, checks.
- `assets/starter.html`: a minimal composition that renders as is.
- `assets/captions.js`: captions from `cues.json`, the spoken word marked, in the safe area.
- `scripts/render.mjs`: lint → check → render → ffprobe → fit to size → contact sheet → sound
  checks (`--help` for options).
- `scripts/sound.mjs`: voice, mix and verify (`--help` lists the music beds and effects).
