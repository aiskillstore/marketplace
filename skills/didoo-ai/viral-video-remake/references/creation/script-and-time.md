# Wording and semantic time

## Quick find

[Write the words that will be spoken](#write-the-words-that-will-be-spoken) ·
[Choose the project frame rate](#choose-the-project-frame-rate) ·
[Timing a wordless passage](#timing-a-wordless-passage) ·
[Choose passage boundaries and picture windows](#choose-passage-boundaries-and-picture-windows) ·
[Measure before choosing durations](#measure-before-choosing-durations) ·
[Keep reference seconds as evidence](#keep-reference-seconds-as-evidence)

Read this when deciding the target wording, performable passages and the meanings that picture and
sound should follow. It also covers measured delivery and wordless passages.

## Choose the project frame rate

`timeline.frameRate` is the delivery rate, not a copy of the reference's measured rate. Start from
30. Use 50 or 60 only when the task asks for that cadence, or the true source content genuinely
requires it; use 24 or 25 only when the task explicitly calls for that cadence. The allowed integers
are in [plan values](plan-values.md#frame-rate). Choose the rate before writing any `frames`, because
every time value follows it. Do not create a high rate by repeating or interpolating frames.

## Write the words that will be spoken

The plan's wording is what the piece says. When a spelling has to be read differently — a coined name,
a brand, an abbreviation, a number said aloud — the renderer resolves that reading. The plan has no
separate pronunciation field.

A task's explicit request for words or a voice-over leads; a title, topic or genre alone is not
such a request. Otherwise the reference decides: a speaking reference supplies the words; a
wordless reference writes `turns: []`. With neither a words request nor a reference, the director
chooses whether the film speaks. A line you add is a change to the film, not a gap to fill. A
wordless piece is finished, not a script waiting to be written.

## Timing a wordless passage

A segment may carry `turns: []` when nothing is said — a pure visual or motion-graphics passage. The
film has no caption layer, so a spoken passage keeps its words in `turns` and a silent one carries
none. Keep it `[]`: a turn whose text carries no word — empty, whitespace, or only anchors — is an
editing state, not a plan state; a role with an empty `avatarId` cannot carry a spoken turn
(`references/creation/plan-values.md`). A pause is not part of the wording: give it time through the passage's frames, and in a
performed passage give the performance its direction in that component's `desc`. Timing then comes
from one of two places, and a typography entry uses exactly one of them: `trigger` follows words
(`[]` shows the entry for the whole film), while `during` names
`windows[]` ids whose `from`/`to` endpoints are counted from their segments' starts, so they move
with the segments and never with a word count. A window may cross segments and be shared.

```jsonc
// in segments[]
{ "id": "packshot", "turns": [], "components": [ /* the visuals */ ] }

// top-level windows[]
"windows": [
  { "id": "price-window",
    "from": { "segment": "packshot", "start": { "frames": 30, "seconds": 1.0 } },
    "to":   { "segment": "packshot", "start": { "frames": 90, "seconds": 3.0 } } }
]

// in typography[], top level and beside segments
{ "id": "price-card", "text": "¥199", "z": 40,
  "style": { "font": "Archivo Black", "weight": 400, "fontSize": "6%", "color": "#ffffff" },
  "layout": "point", "pos": "50%,50%", "during": ["price-window"] }
```

## Choose passage boundaries and picture windows

Choose Segment boundaries from natural production passages and delivery length, not from every
picture cut.

**A Segment is a passage, not a shot.** A segment is at least 1 second. Camera cuts and flash effects belong inside one segment's `desc`, or as an effect inside a longer window; they do not become segments. A picture shot window is at least 0.5 second. The 4-second generation minimum is a request, not a segment length. That floor belongs to the chosen video model (it may be 4 s, 5 s or 6 s, or `-1` for automatic) and is applied at build; stage 1 writes the passage's content, not the request.

A picture is on screen for its `during` window; `sourceTime` only chooses which stretch of the
material plays. Several distinct shots inside one passage are several
windows, each bound by its own component — a second `sourceTime` on the same window stacks a second
picture on the first instead of cutting to it. One spanning window or an untimed take covers its
measured groups as one picture span, not as cuts between them.

```jsonc
// One 120-frame passage at 30 fps, three shots: three windows, one clip bound to each.
"windows": [
  { "id": "hook-wide",   "from": { "segment": "hook", "start": { "frames": 0,  "seconds": 0 } },
                          "to":   { "segment": "hook", "start": { "frames": 45, "seconds": 1.5 } } },
  { "id": "hook-insert", "from": { "segment": "hook", "start": { "frames": 45, "seconds": 1.5 } },
                          "to":   { "segment": "hook", "start": { "frames": 84, "seconds": 2.8 } } },
  { "id": "hook-turn",   "from": { "segment": "hook", "start": { "frames": 84, "seconds": 2.8 } },
                          "to":   { "segment": "hook", "start": { "frames": 120, "seconds": 4 } } }
]
// in the passage's components: wide-clip during ["hook-wide"], insert-clip ["hook-insert"],
// turn-clip ["hook-turn"] — three components, three windows, one passage.
```

## Measure before choosing durations

For a new or revised A-roll performance, choose time from the target's words, delivery, and action.
The reference timeline remains useful for understanding rhythm and relationships; the new performance
establishes their actual timing. Even unchanged words may take a different amount of time with a new
speaker or delivery.

`node references/creation/estimate.mjs` is stage 1's local speech estimator. It counts pronunciation
units and estimates how many seconds they need at the chosen language and pace, using local
computation:

```bash
node references/creation/estimate.mjs --text "You expect me to type every coffee?" --language en --pace normal --rounding ceil
node references/creation/estimate.mjs --text "<the wording, in its own language>" --language zh --pace fast --rounding round
```

Stage 1 has no Source, so it measures each passage's own wording with `--text` — one call per
passage.

Anchors (`@name`, `@{name}`, `@/name`) are not spoken wording. Strip them before measuring, and give
intended silence its time through `--padding` or the passage's frames; a pause is never written into
the plan's wording.

The plan's `meta.language` decides how a passage is measured. The local estimator counts `en`, `zh`,
`ja` and `es` itself. For `de`, `fr`, `pt`, `id` and `vi`, measure with `--language en --rate <the
normal rate in references/creation/plan-values.md>`; for `ko`, `tr` and `uk`, run
`node references/creation/estimate-units.mjs --language ko|tr|uk --text "<the wording>"` and divide by
the same table's rate. Never pass `--language auto`: it guesses from the words, and a French or
Turkish passage reads as Spanish. The estimator reports its counter's own language, not the plan's.
Keep one delivery density across the piece.

Choose `--pace slow|normal|fast` from the intended delivery: conversational explanation may suit
`normal`, while brisk, tightly cut social delivery often suits `fast`. The estimator prints the actual
units-per-second rate; `--rate` lets you choose it directly. Mandarin counts Han characters as
approximate syllables and embedded English by syllable; English counts syllables rather than words.
Set `--language zh` for Chinese copy, including copy with English product names.

The density includes ordinary phrasing pauses. `--padding` reserves additional time for an intended
reaction, demonstration or held pause. Keep related performances at a coherent delivery density. Initial
estimates can retain fractions with `--rounding none`. `--rounding ceil` or `round` chooses the
**generation request's** whole-second duration, not the passage's `duration` in the plan; the request
is a whole number of seconds; the chosen model's range applies at build.

An estimate sizes the authored words at the chosen pace; it is not an upper bound on a generated
performance. For a visible generated take that speaks, size the passage and the window for the whole
performance described above, and give the take enough span to cover it. A whole-second request or a
model's minimum duration does not make a shorter passage window sufficient, and an estimate that
merely fits does not promise that the generated take will finish inside it.
Do not treat the narrowest estimate that fits as a delivery target; leave the passage room for
variation in generated delivery that the plan does not control.

The local estimator does not count digits or currency signs as pronunciation units. The plan keeps
the authored wording; the renderer resolves its reading. If a passage contains them,
`check-plan-timing` skips its estimate (a skip is not a fit); to estimate it yourself, pass the
intended spoken form to `estimate.mjs --text`, or leave enough room in the passage.

A passage's `duration` is the user-level target its share gives it; where no share fixes it, it comes
from the local estimator. For generated speech this is an estimate, not final timing: the renderer
measures the performance and the local agent records only the returned unit's actual duration in its
local reuse record
([local reuse record](generation.md#keep-the-local-reuse-record)); the plan is not written back. Either way it
is not rounded to the request's whole seconds:
take those seconds once, convert to whole frames (`frames = round(seconds × fps)`), and let
`seconds` follow the frames (`round(frames / fps, 2)`). Frames are the plan's only time truth; every
`start`, `duration` and `end` derives from them.

Changing a passage's wording reopens its timing decision. Re-measure the affected wording and update
its `duration`, the direction's stated finish and the take span together; new words with the old
seconds are a plan defect, even when the text still fits the same segment count. Run
`node references/creation/check-plan-timing.mjs plan.json` before handover. It is advisory: a `normal`
warning means only fast delivery fits the estimated pace, and a fast warning means even that estimate
is tight. Neither proves what a generated take will deliver. If the direction calls for fast delivery
and the passage is sized for that pace, keep it; otherwise adjust the passage where you are free to.
When the total or segment time is a hard requirement, shorten wording only where the brief leaves it
open or choose a generation mode that can fit; do not add a fast-delivery prompt just to make an
estimate pass.

**Audio-only narration**: when the narration audio is supplied, measure the file with
`node references/creation/media.mjs probe <file>` (or `ffprobe`) and write its real duration. When
the narration is generated (VoiceDesign/VoiceClone), the local estimator sets its duration and the
renderer resolves the actual audio length internally; the local agent records only the returned
unit's actual duration in its local reuse record, not in the plan. **Visible speaking takes** are
different: stage 1 still sizes the passage and its windows for the whole required performance, and
the generation request's literal duration is what the model renders. When that take is the
passage's only picture, size the request to cover the passage: a longer take is trimmed at the
window, while a shorter one leaves the tail to the backdrop (no implicit hold). If the take must
cover the passage, prefer `ceil`. Covering the passage with the request does not make an undersized
passage complete: its duration and `during` window must still hold the whole required performance.
A shorter `during` window covers only the part whose required spoken turns complete inside it; a
short tail may be left to the backdrop or disclosed, never planned to cut off required speech.
**A visible speaking take** is executed by the renderer: it measures the native performance and owns
how it fits the target passage and windows; required words are never cut. The plan's passage and
window times remain targets. The local agent does not trim takes, move windows, or record internal
take/window timing; it measures the returned unit file and records that unit's actual duration in
its local reuse record. A reused unit is measured the same way. If the estimate is above the chosen
model's maximum, the renderer splits it into `ceil(duration / the model's maximum)` takes, laid end
to end; stage 1 writes the content span and never splits for a model it does not know.

**Timed spans that do not follow words**: declare a `windows[]` entry whose `from`/`to` are segment
endpoints and give the element a `during` id list. The window length is derived from the two
endpoints; it may cross segments and be shared. At a boundary, `from` uses the next segment's `start:0`
and `to` uses the previous segment's end (film end: the last segment's end). Do not store absolute
times, and do not use a window where a `trigger` (word anchor) says the same thing. A kept `clip`
uses one `during` window, as long as its `sourceTime` at its speed unless `loop` is on, never `trigger`; a repeated `during` id counts once.

Add `--json` for the same numbers in a script: `units`, `rate`, `seconds`, and the `policy` it
applied — `language`, `pace` or `rate`, and `rounding`, plus `paddingSec` when a padding was given.

An energetic performance can still give a dense explanation room to breathe. Use the reference's
pronunciation-unit count over its spoken passages to inform a candidate rate, then choose for the target's language,
terminology and actions. Inspect the effective density after rounding each request: fitting every
line into the shortest supported duration can make the whole delivery rushed. Keep the chosen rate
and meaningful padding with the production's direction so later Segments follow the same decision.

Let that estimate inform the shape of the passage. A short line may belong with the next response,
benefit from a little fuller wording, or leave room for a meaningful action. A long passage may read
better with tighter copy or a split at a natural change of thought. Preserve the intended meaning and
energy while finding a performable shape, then measure the affected wording again. The
[Generated video direction](../playbooks/craft/video-direction.md#size-the-request-around-the-delivery)
applies this judgment to the passage's shape; the chosen model's request range is applied at build.

For a wordless Segment, choose the requested duration from the action, music or visual rhythm.
Speech-rate measurement has no role there; the resulting media still determines its Segment span.

## Keep reference seconds as evidence

A clone inherits the reference's **span** as its plan target. Its probed duration is the length the
film targets — within
**one second or one percent of that duration, whichever is larger** — unless the task asks for another
length. Settle that number before writing passages, and give each passage its share of it, sized from
the measured cut-or-beat index — shot shares in `evidence/ref-measure.json` when the map has
measured cuts (group the measured shots into passages and let `measure-reference.mjs scaffold` write
the durations and windows; `references/creation/reference-video.md` owns the command), or the beat index you
recorded while reading a wordless piece with no measurable cuts: the reference's own seconds set the proportion.
When the task names another total length, pass it to `scaffold --duration`; every share scales.
Write each passage to its share at the rate you took from the reference.
In a spoken passage, wording that measures well short of its share is a beat you have not written, and
wording that overruns it is a claim to cut or merge. The plan target does not guarantee the rendered
length; the renderer may return a different unit duration. The local agent records only the returned
unit's measured duration, not internal window timing.

The reference's **per-range seconds** are the other thing. Keep the original seconds and the words or
content event each range serves as evidence about the reference, and write the target's relation
against its own wording. Do not copy a reference timestamp into the target, and do not preserve an
incidental lead or lag unless that offset itself is part of the design.

Take the delivery rate from the reference as well: count its words over its probed duration, or measure
its transcript with the estimator, and pass that rate. A pace preset is a guess about a film that was
supposed to be read.
