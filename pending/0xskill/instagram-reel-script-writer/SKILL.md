---
name: instagram-reel-script-writer
description: Write shoot-ready Instagram Reel scripts of 7-90 seconds - a first-second hook that combines the opening visual, on-screen text and spoken line, a timed beat sheet with shots, on-screen text, voiceover and edit notes, a shot list, music direction by genre and tempo instead of named trending audio, a cover line, and a caption with one CTA and at most 5 hashtags - then check that the voiceover fits each beat with a bundled timing script. Use this whenever someone wants to plan, script, storyboard or outline an Instagram Reel or IG short video, turn an idea, blog post or product into a Reel, fix a Reel that loses viewers in the first seconds, or write a talking-head, tutorial, before-and-after, POV or list Reel, even if they just say "make me a reel about X".
license: MIT. The full text is in LICENSE.txt
metadata:
  version: "1.0.1"
  updated: "2026-12-25"
---

# Instagram Reel script writer

Turn an idea into a Reel the user can film and edit today: one Markdown file with the hook,
a timed beat sheet, a shot list, audio direction, the cover line and the caption. Write every
deliverable in the language the user writes in.

Platform facts (length limits, recommendation cutoff, music access, safe zones, hashtag limit)
are in `references/instagram-reels-facts.md` with sources and check dates. The short version:
Reels over 3 minutes are not recommended to new audiences, shoot 9:16, keep text out of the
bottom third, never name a specific trending song, and use at most 5 hashtags.

## 1. Pin down the brief

Read the request for:

- **Topic and the single takeaway** the viewer should leave with. One Reel, one idea.
- **Account and audience**: niche, who watches, what they already know.
- **Format**: talking head, tutorial, before/after, POV, list, myth vs fact, process. If none is
  named, choose with the table in `references/reel-formats.md` and say why in one line.
- **Length**: use the user's number. Without one, pick 15-30 s for POV and before/after, 30-45 s
  for tips and talking head, 45-60 s for tutorials; 90 s only when the steps need it.
- **Who is on camera and what they can film**: face or hands only, location, props, product.
- **Goal / CTA**: save, share, comment, follow, visit, buy.

Do not interview the user. Fill gaps with sensible defaults, list them under "Assumptions" at
the top of the script, and keep going. Never invent results, prices, statistics or claims: use a
visible placeholder like `[your number]` and note it.

## 2. Write the hook (first second)

Read `references/hook-patterns.md`. Write three hook options on different patterns, each with:

- **Visual**: what is in frame at 0:00 (something already happening; no logo or greeting).
- **On-screen text**: 3-8 words, readable in a second.
- **Spoken line**: one sentence that adds to the text instead of repeating it.

Use the strongest one in the beat sheet and keep the other two as alternates the user can test.

## 3. Build the beat sheet

Follow the beat structure of the chosen format (`references/reel-formats.md`, including the
timing templates for 15/30/60/90 s). The beat sheet is a Markdown table with exactly these
columns, so the timing checker can read it:

| Time | Shot / visual | On-screen text | Voiceover | Edit & sound |
| --- | --- | --- | --- | --- |
| 0:00-0:02 | ... | ... | ... | ... |

Rules that make a beat sheet filmable:

- **Times are contiguous** (`0:00-0:02`, `0:02-0:05`, ...) and the last end time equals the
  target runtime.
- **One idea per beat**, 1-6 seconds each. Change the picture at least every 2-4 seconds
  (new shot, punch-in, B-roll, text change) so the Reel never sits still.
- **Voiceover fits the beat**: about 2.5-3 words per second. Visual-only beats (reveals, music
  drops) are written `—` in the Voiceover column.
- **On-screen text carries the story with sound off**: short labels, step numbers, the key
  number. Put the text position in the Shot column when it matters ("text upper third").
- **Edit & sound** says how the beat is cut and what the audio does: hard cut, jump cut, speed
  ramp, match cut, whoosh, beat drop, music ducks under voice.
- **The payoff answers the hook**, and the CTA comes last, once.
- Directions inside the Voiceover column go in [square brackets] so they are not counted as
  speech.

## 4. Check the timing

Save the script (default `reel-script.md`, or the name the user gave) and run the checker from
the skill folder (Node 18 or newer, no install needed):

```sh
node scripts/check-reel-timing.mjs path/to/reel-script.md --target 30
```

It reports each beat's duration, spoken words and the seconds they need at 160 wpm (`--wpm 140`
for a calm voice, `--wpm 180` for a fast one), on-screen words that cannot be read in time, gaps
or overlaps between beats, and the total runtime. Fix every error (cut words or lengthen the
beat) and rerun until it exits with 0 errors. Paste the summary line into the "Timing check"
section. If Node is not available, count words by hand and say so.

## 5. Write everything around the beat sheet

- **Shot list**: every shot the beat sheet uses, grouped by setup or location so it can be
  filmed in one session, with framing (close-up, wide, overhead, POV) and any props. Mark
  B-roll that can be shot in advance.
- **Audio direction**: genre, tempo (slow / mid / upbeat, or a BPM range), mood, and where the
  energy should rise or drop, mapped to beats. Never name a specific song or "trending audio";
  for business accounts point to Meta's Sound Collection or their own licensed or original
  audio (see the facts file for why). For talking-head Reels say how loud the music sits under
  the voice.
- **Cover**: the cover frame (which beat) and a cover text of 2-6 words that works in the
  profile grid.
- **Caption**: hook line first (with the keyword someone would search for), 1-3 short lines of
  context, one CTA, then at most 5 relevant hashtags on the last line. Under 2,200 characters.
- **Filming and editing notes**: 4-8 bullets specific to this Reel: camera position for
  match cuts, lighting, captions on (many watch without sound), text inside the safe area, what
  to film twice.

## Output template

````markdown
# Reel script: <title>

**Format:** <format> · **Length:** <N> s · **Goal:** <CTA goal> · **Audience:** <who>
**Takeaway:** <one sentence>
**Assumptions:** <defaults chosen, placeholders to fill, or "none">

## Hook options
| # | Pattern | Visual (0:00) | On-screen text | Spoken line |
| --- | --- | --- | --- | --- |
| A (used) | ... | ... | ... | ... |
| B | ... | ... | ... | ... |
| C | ... | ... | ... | ... |

## Beat sheet
| Time | Shot / visual | On-screen text | Voiceover | Edit & sound |
| --- | --- | --- | --- | --- |
| 0:00-0:02 | ... | ... | ... | ... |

## Shot list
### Setup 1: <location / framing>
- ...

## Audio direction
...

## Cover
**Frame:** ... · **Cover text:** ...

## Caption
```caption
<caption with at most 5 hashtags on the last line>
```

## Filming & editing notes
- ...

## Timing check
<checker summary: runtime, spoken words, 0 errors>

## Next steps
<3-5 bullets: shoot order, edit, captions, post, what to watch in Insights (retention at 3 s, saves, shares)>
````

## Quality bar

Before handing over, check that:

- frame one has action plus 3-8 words of on-screen text, and the hook is paid off;
- the beat times are contiguous and end at the target length, and the checker shows 0 errors;
- the picture changes at least every 4 seconds, and the Reel makes sense with sound off;
- music is described, not named; the caption has one CTA and at most 5 hashtags;
- nothing in the script claims a fact or result the user did not give.

Reply with the file path and a two-line summary (format, length, hook used); the full script
lives in the file.
