# Thumbnail composition

How to turn a video's promise into three thumbnail concepts that differ enough to test, and how
to express each one in `thumbnails.json` for `scripts/render-thumbnail.mjs`.

## Contents

1. What a concept is
2. The five layouts
3. Text on the image
4. Colour and contrast
5. Subjects, placeholders and the user's own images
6. Shapes
7. Reviewing the renders
8. Counter-examples

## 1. What a concept is

One concept = one idea a viewer gets in about a second, seen at 160-360 pixels wide. Write it
down before choosing a layout:

| Field | Example |
| --- | --- |
| Idea (one sentence) | "How little the material cost is the hook." |
| On-image text (at most 4 words) | `$14` + `one board` |
| Focal subject | the finished step stool, three-quarter view |
| Layout | `big-number` |
| Colours | brand forest-green background, amber number |
| Pairs with title | "I Built a Step Stool With Only Hand Tools (First Project)" |
| Why this pair | the title gives the project and the constraint; the image makes the cost the surprise |

The three concepts must differ in the idea, not just in colour: for example the result (a
number), the proof (a screenshot with a callout), and the change (before / after). YouTube says
variants that are too similar make a test run longer without a winner.

## 2. The five layouts

| Layout | Use it when | Text fields | Subject |
| --- | --- | --- | --- |
| `text-left` | A short claim next to a person or object | `text` (+ `badge`) | right half (`flip`: left) |
| `big-number` | The video has a real number worth showing: money, time, a count, a percentage | `number` (max 10 characters) + `text` (+ `badge`) | narrow right strip (`flip`: left) |
| `face-words` | A reaction or a warning; the creator appears in the video | `text`: 2-3 words, stacked one per line | large face, left (`flip`: right) |
| `split` | A before / after, a this vs that, a wrong vs right | `left.label`, `right.label` | one per side |
| `screenshot-callout` | Proof on a screen: an app, a chart, a statement, a setting | `text` (+ `badge`) | tilted screenshot frame with a circle |

Set `"subject": { "type": "none" }` on `text-left`, `big-number`, `face-words` or
`screenshot-callout` for a text-only design across the full width.

The renderer keeps text out of the bottom-right corner, where feeds show the video length, and
sizes every text block to the largest size that fits its zone.

## 3. Text on the image

- **At most 4 words** in total (headline, number, badge and labels together; for Chinese,
  Japanese and Korean count about 2 characters as one word). The renderer warns above 4.
- **Do not repeat the title.** The renderer warns when most of the on-image words also appear
  in the paired title. Add what the title leaves out: the number, the emotion, the verdict.
- **Highlight one word** with `*asterisks*`: it gets an accent box (or accent colour with
  `"highlight": "color"`). One highlight per concept.
- **Uppercase** is the default (`brand.uppercase`); set it to `false` for a softer channel
  style. Chinese, Japanese and Korean are not affected.
- **No emoji** on the image (they cannot be rendered); put symbols in words or shapes.
- **Short words fit bigger.** If the renderer reports that text was "shrunk to fit", cut a
  word or use a shorter synonym; do not accept small text.
- **Language:** the on-image words, the `note` text and `placeholderLabel` are in the user's
  language. For Chinese, Japanese or Korean set `brand.font` to an installed CJK font; the
  renderer names the ones it finds.

## 4. Colour and contrast

- Start from the user's brand colours: `background`, `text`, `accent`, `accentText` (text drawn
  on the accent). `background2` adds a diagonal gradient. A concept may override any colour in
  its own `colors` object, which is a good way to make one variant visibly different.
- High contrast between text and background matters more than any particular hue. The renderer
  computes the WCAG ratio for every text-on-colour pair and warns below 4.5:1 (3:1 for arrows
  and shapes). Fix every contrast warning: darken the background, lighten the text, or swap
  `accentText`.
- One accent colour per concept. Three colours on the image is plenty.
- Without brand colours, choose a dark or a light base with one saturated accent, and say so
  under Assumptions.

## 5. Subjects, placeholders and the user's own images

- `subject.type`: `face`, `product`, `screenshot`, `object` or `none`. Each draws a labelled
  placeholder: a dashed frame, a simple silhouette, the `placeholderLabel` tag and the `note`.
- Write the `note` as a shot instruction for the creator or designer: who or what, expression,
  framing, for example "Your hands planing the board edge, shavings flying". Keep it under about 12 words.
- If the user gives a local PNG or JPEG file (their photo, product shot or screenshot), set
  `subject.image` to its path (relative to `thumbnails.json`). The renderer embeds it; nothing is
  downloaded. `"fit": "cover"` (default) fills the slot and crops; `"contain"` shows the whole
  image anchored to the bottom, which suits a cut-out photo with a transparent background.
- Never fetch images from YouTube or the web, never use stock photos, and never generate faces
  or people. A placeholder is the honest answer when there is no photo yet.

## 6. Shapes

- `shape`: `arrow`, `circle`, `both` or `none`. `target` is `[x, y]` from 0 to 1 inside the
  subject slot (for example `[0.66, 0.5]` is right of centre, halfway down).
- `screenshot-callout` defaults to `both` (a ring on the detail plus an arrow from the text).
  The other layouts default to `none`; add an arrow only when it points at something the viewer
  should look at.
- `split` draws its own divider and a centre arrow.

## 7. Reviewing the renders

Open `thumbnails/contact-sheet.png` and each `concept-N.png`. Check, and fix the spec if not:

- [ ] At the 160 px size, each concept's idea is still clear and the words are readable.
- [ ] The three concepts look different from each other at a glance (layout or colour).
- [ ] Nothing is clipped, overlapping or touching the edge; nothing important in the
      bottom-right corner.
- [ ] One clear focal point per concept; the highlight lands on the right word.
- [ ] Each title under its thumbnail adds information rather than repeating the image.
- [ ] The renderer printed no warning you cannot justify in `titles-and-thumbnails.md`.

## 8. Counter-examples

| Don't | Why | Do |
| --- | --- | --- |
| Put the whole title on the image | Reads as a wall of text at 160 px and wastes the title | 2-4 words that add to the title |
| Three concepts with the same layout in three colours | Too similar to produce a winner | Three different ideas (result, proof, change) |
| A shocked face and a red arrow at nothing | Promises drama the video does not have | Point the arrow at the real detail the video shows |
| A number the video never shows | Misleading; against YouTube's thumbnail and spam policies | Only numbers from the user's material |
| Light grey text on white | Fails contrast; invisible when small | Fix every contrast warning |
| Small text "to fit everything" | Unreadable on phones | Fewer words, bigger type |
