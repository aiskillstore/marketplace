---
name: youtube-title-thumbnail-lab
description: Build a YouTube title and thumbnail test kit for one video - 10+ title variants grouped by angle with character counts checked against YouTube's 100-character limit, three clearly different thumbnail concepts (one idea, at most four on-image words that do not repeat the title, a focal subject, layout and colours, the title each pairs with), each rendered as a 1280x720 PNG draft by a bundled SVG-to-PNG renderer, a contact sheet that previews them at feed and small sizes next to their titles, and a test plan for YouTube Studio's A/B Testing (Test and compare). Use this whenever someone wants YouTube titles, title ideas, thumbnail ideas, a thumbnail draft or mockup, title and thumbnail A/B tests, better click-through or packaging for a video, or asks what to call a video or what to put on its thumbnail, even if they only paste a topic, an outline or a script.
license: MIT. The full text is in LICENSE.txt
compatibility: Node.js 18+ for the bundled scripts; the PNG drafts also need the npm package @resvg/resvg-js 2.6.2 (MPL-2.0, free, about 4 MB, no browser). Titles, concepts and the test plan work in any agent that can write files.
metadata:
  version: "1.0.1"
  updated: "2026-12-25"
---

# YouTube title and thumbnail lab

A viewer decides from the title and the thumbnail together, usually at a glance and at a small
size. This skill turns what the video actually delivers into a set of honest, testable
packages: titles by angle, three thumbnail concepts drawn as layout drafts, and a plan for
YouTube's own A/B test, which picks the winner by watch time. A title or thumbnail that
over-promises loses that test and breaks YouTube's policy on misleading metadata, so every
variant here is anchored to the video's real content.

Write everything for the user (titles, on-image words, notes, the Markdown file) in the language
the user writes in, and the titles in the video's language if they say it differs.

Deliverables, in one output folder:

- `titles-and-thumbnails.md`: what the video delivers, titles by angle with counts, the three
  concepts, the pairings to test, the test plan, next steps;
- `thumbnails.json`: the render spec (editable, re-renderable);
- `thumbnails/concept-1.png` ... `concept-3.png` (1280x720) and `thumbnails/contact-sheet.png`.

YouTube facts with sources (title limit, thumbnail specs, who can upload, A/B testing, policy)
are in `references/youtube-thumbnail-facts.md`. State only those; anything else is labelled as
guidance.

## 1. Read the brief

From the request take: the video topic, outline or script; the channel and its audience; the
format (tutorial, review, story, experiment...); whether the creator shows their face; brand
colours and font; any local image files they gave (photo, product shot, screenshot); and the
language. Do not interview the user: pick sensible defaults, list them under "Assumptions", and
keep going. If the user names a colour without a hex code ("forest green", "my usual orange"),
pick a fitting hex code yourself and list it under Assumptions so they can change it.

Then write the **promise inventory**: 3-8 short bullets of what the video really delivers (the
result, the method, the surprise, the story, the proof on screen), using only the user's
material. Every title and every concept must point at one of these bullets. Never invent
numbers, results, quotes or statistics; if a strong title needs a fact you do not have, mark
it `[check: ...]` in the Markdown and keep it off the thumbnails.

## 2. Write the titles

Read `references/title-angles.md`. Write 10-15 titles across at least three angles (result or
number, how-to, curiosity gap, contrarian, mistake, story, comparison, question), two or three
per angle, each followed by its character count in brackets. Rules: at most 100 characters (a
hard YouTube limit), no `<` or `>`, key words in the first 50-60 characters (guidance), at most
one ALL-CAPS word, no emoji unless the channel uses them, nothing the video does not deliver.

## 3. Design three thumbnail concepts

Read `references/thumbnail-composition.md`. Make three concepts that differ in the idea, not just
the colour (for example: the result as a big number, the proof as a screenshot with a callout,
the change as a before / after). For each, decide:

- the idea in one sentence;
- the on-image text: at most 4 words, not a repeat of the paired title;
- the focal subject (a placeholder with a shot note, or the user's own image file);
- the layout: `text-left`, `big-number`, `face-words`, `split` or `screenshot-callout`;
- the colours (brand colours; one concept may use a variant to stand apart);
- the title it pairs with and why the two work together.

Use `face-words` or a face subject only when the creator appears on camera; for faceless
channels use a product, a screenshot, an object or a number.

## 4. Write the render spec

Write `thumbnails.json`. Run `node scripts/render-thumbnail.mjs --help` (from the skill folder)
for the full schema. Example:

```json
{
  "brand": { "background": "#1B4332", "text": "#FFF8EC", "accent": "#F4A261", "accentText": "#1B4332" },
  "channel": "Offcut Workshop",
  "duration": "11:20",
  "placeholderLabel": "PLACEHOLDER",
  "concepts": [
    { "name": "The cost", "layout": "big-number", "number": "$14", "text": "*one* board",
      "subject": { "type": "product", "note": "The finished stool, three-quarter view" },
      "title": "I Built a Step Stool With Only Hand Tools (First Project)" },
    { "name": "The joint", "layout": "text-left", "text": "Just *wood*",
      "subject": { "type": "object", "note": "Close-up of the wedged through-tenon" },
      "shape": "arrow", "target": [0.5, 0.45],
      "title": "The Wedged Joint That Holds Without Screws or Glue" },
    { "name": "The weekend", "layout": "split",
      "left": { "label": "Saturday", "subject": { "type": "object", "note": "Rough pine board on the bench" } },
      "right": { "label": "Sunday", "subject": { "type": "product", "note": "Finished stool, same angle" } },
      "title": "From Rough Pine Board to Step Stool in One Weekend" }
  ]
}
```

`*asterisks*` highlight one word with the accent. `duration` (optional) is the video length: the
contact sheet draws it as the length stamp in the corner, and leaves the stamp out when it is
missing; never make one up. `title` is the title the concept pairs with
(checked against the 100-character limit and shown under the thumbnail on the contact sheet).
`image` paths are local PNG or JPEG files relative to `thumbnails.json`; never download or
generate images. Write `placeholderLabel` and every `note` in the user's language. For Chinese,
Japanese or Korean text set `brand.font` to an installed CJK font (the renderer lists the ones
it finds when the default font lacks a character).

## 5. Render and look

The renderer needs Node 18+ and one npm package, `@resvg/resvg-js` 2.6.2 (MPL-2.0, free, about
4 MB, no browser). Install it once in a work folder outside the deliverables, then render:

```sh
mkdir -p thumb-work && cd thumb-work
npm install @resvg/resvg-js@2.6.2
node <skill-folder>/scripts/render-thumbnail.mjs <output-folder>/thumbnails.json --out <output-folder>/thumbnails
```

(`--deps <folder>` points at the folder holding `node_modules` when you run from elsewhere;
`--svg` also writes vector files a designer can open; `--font-file` loads a brand font file.)

It validates the spec (clear messages for a wrong layout, a missing field, a bad colour, emoji,
a title over 100 characters), sizes every text block to fill its zone, and prints one line per
concept plus warnings: low WCAG contrast, more than 4 words, text shrunk below a size that reads
at 160 px wide, text in the bottom-right duration corner, on-image text repeating the title,
a PNG over 2 MB (YouTube's mobile upload limit). It stops with an error when text cannot fit at
all or the font lacks a character.

The contrast check covers every pair the layouts draw: `text` on `background` (and on
`background2`), the big number (`accent`) on `background`, `accentText` on `accent` (highlight
boxes, badges, the right label of `split`), `text` on the left side of `split`, `accent` on
`background` for highlighted words when `"highlight": "color"`, and, at 3:1, `accent` on
`background` for arrows, circles and the `split` divider. A dark accent on a dark background
therefore warns even if the headline itself is fine.

Fix the spec and re-render until no warning is left that you cannot justify. Then **open
`thumbnails/contact-sheet.png` and each concept PNG** and check them against the review list in
`references/thumbnail-composition.md` (readable at 160 px, three visibly different ideas, nothing
clipped, one focal point, title and image add to each other). Adjust and re-render if needed.

If npm or the package cannot be installed, still deliver the Markdown and `thumbnails.json`,
say the PNGs could not be rendered and why, and give the exact commands to render them later.

## 6. Plan the test

Pair each concept with one title (three pairings at most: YouTube tests up to three). Put the
pairing you would publish without a test first, because with no clear winner YouTube keeps the
first option. Choose the mode: "Thumbnail only" (one title, three thumbnails) to learn what the
picture does, or "Title and thumbnail" (three pairs) when unsure about both; "Title only" if
the user cannot use custom thumbnails yet.

In the test plan state only what YouTube's Help page says (see the facts file): up to 3
variants; winner by watch time, with results Winner, Performed Same or Inconclusive; done within
two weeks; desktop YouTube Studio with advanced features; not for Shorts, made-for-kids, mature
or private videos; changing the title or thumbnail stops the test; upload thumbnails of at least
1280 x 720 or all test images are downscaled. Custom thumbnails need a verified account. Cite
https://support.google.com/youtube/answer/16391400 with the check date. Do not predict
click-through rates or quote statistics.

## 7. Write titles-and-thumbnails.md

````markdown
# Titles and thumbnails: <video>

**Channel:** ... · **Audience:** ... · **Format:** ... · **Language:** ...
**Assumptions:** <defaults chosen, or "none">

## What the video delivers
- <promise inventory, 3-8 bullets>

## Titles
### <Angle>
1. <title> (<character count>)
2. ...
### <Angle>
...

## Thumbnail concepts
### Concept 1: <name>
- **Idea:** <one sentence>
- **On-image text:** "<at most 4 words>"
- **Focal subject:** <placeholder note, or the user's file>
- **Layout and colours:** <layout> · <colours>
- **Pairs with:** title #<n>, because <why the two work together>
- **File:** thumbnails/concept-1.png

## Pairings to test
| Variant | Thumbnail | Title | What it tests |
| --- | --- | --- | --- |
| A (default) | concept-1.png | <title> | <angle / idea> |

## Test plan (YouTube Studio A/B Testing)
<mode, how to set it up, eligibility, how the winner is chosen, duration, what not to do during
the test, what to do after; source URL and check date>

## Files
- thumbnails/concept-1.png ... concept-3.png (drafts to finish), thumbnails/contact-sheet.png (preview only)
- thumbnails.json (edit and re-render)

## Next steps
<3-5 bullets: shoot or pick the photos, finish the designs at 1280x720 or larger, set up the test, check the result in Analytics after it ends>
````

Then run the title check on the finished file and fix every error:

```sh
node <skill-folder>/scripts/check-titles.mjs <output-folder>/titles-and-thumbnails.md
```

It has no dependencies (no npm install) and runs from any folder with Node 18+.
It reads the list items under `### <angle>` inside the `## Titles` section (pass
`--section "<heading>"` if your heading is in another language), and reports the count, each
length, wrong written counts, duplicates and near-duplicates, the 100-character limit and `<` `>`.

## Quality bar

- 10+ titles, at least 3 angles, every count correct, every title at most 100 characters, the
  checker exits with 0 errors; no title or image promises anything outside the promise inventory.
- Exactly three concepts, three different ideas, at most 4 on-image words each, none repeating
  its title; brand colours used; the renderer exited cleanly and you looked at the contact sheet.
- The test plan names YouTube Studio's A/B Testing (Test and compare), states only what the
  Help page says, and cites it with the check date. No invented statistics anywhere.

## Counter-examples

- Ten titles that are one sentence reworded: they are near-duplicates and teach the test nothing.
- A thumbnail that restates the title word for word, or carries a sentence.
- "Thumbnails with faces get 30% more clicks": an invented statistic; YouTube publishes no such
  number.
- A shocked face, an arrow and "INSANE" on a calm tutorial: misleading, and it loses on watch
  time.
- Downloading a photo of the creator from their channel, or generating a face: use their own
  file or a placeholder.

Reply with the output folder, the three pairings (concept and title) and any warnings you
accepted; the full kit lives in `titles-and-thumbnails.md`.
