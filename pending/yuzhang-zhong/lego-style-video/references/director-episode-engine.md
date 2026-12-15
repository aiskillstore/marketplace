# Director Episode Engine (1.3.0)

The local renderer can now shoot a story the way a brickfilm crew would: a director script
covers and paces the scenes, film-grammar cameras frame the minifigs, an acting layer moves
them between key poses, and an edit stage cuts, captions, scores and finishes the plates.

## Pipeline

```text
script.txt ──director.mjs──▶ episode.json + shotlist.md + story_arc.svg
episode.json ──drift_check.mjs --pack──▶ Gates 1–13
episode.json ──render_preview.mjs --spec──▶ plates (depth in alpha) ──edit──▶ MP4 + GIF + boards
```

| Module | Role |
| --- | --- |
| `director.mjs` | Screenplay parser and coverage rules: establishing wide, two-shot then singles, reactions, inserts, no jump cuts, reading-time dialogue, cold open, slate chips, end title. |
| `cinema_rig.mjs` | Solves `size` / `subject` / `angle` / `lens` / `move` into a camera at every instant, with occluder avoidance and handheld noise. |
| `acting.mjs` | Gestures (shrug, hands on hips, fist pump, cry …), anticipation and settle, talk beats, blinks and gaze. |
| `spring_motion.mjs` | Optional `--motion bounce`: squash, overshoot and settle on moves. |
| `edit_pipeline.mjs` | Timeline, transitions, ASS captions, slate and end title, soundtrack and SFX, delivery at -14 LUFS. |
| `film_finish.mjs` | Film looks (LUT), bloom, macro depth of field from the depth plates, grain, stop-motion holds. |
| `story_arc.mjs` | Story rise and fall, attention drops, the strongest moment, Gate 13. |
| `scene_kit.mjs` | Free-form props and sets, including studded `brick` / `plate` / `tile` parts. |

## What makes it read as real plastic on a table

- **Tabletop light** (`lightPreset: "tabletop"`, the episode default): a warm soft key from a
  window high on the left, a weak cool fill, a warm back rim, low ambient, deep contact shadows,
  and plastic that keeps its own colour in the shade. The set behind sits a stop under the
  minifigs, in a pool of window light. Space and castle sets keep their own presets.
- **Macro depth of field**: a minifig is 4 cm tall, so the room behind it melts even at f/2.
  Every shot of the cinematic style gets it (`look.dofAll: false` turns that off for preset
  cameras); film-grammar cameras keep their subjects and anyone behind them sharp.
- **Foreground framing**: `camera.foreground` puts a soft brick close to the lens in a lower
  corner. A moving camera slides past it, which sells the scale. `"auto"` (the director's
  default) tries both corners and keeps the first one where the brick covers no minifig; with
  no free corner the shot plays without it. `"left"` / `"right"` pin it.
- **The lens stays in open air**: when a move carries the camera into or behind the set (the
  back wall, a prop), a spring arm pulls it in front, easing in before and out after. Scenery
  right next to the subject, like the build table, is framing: shooting over it is left alone.
  `camera.springArm: false` opts out.
- **Steady coverage**: when someone crosses between the lens and the subject, the camera swings
  around the subject once for the whole shot, in one direction, instead of flipping sides frame
  by frame.
- **Stop motion on twos**: plates render at 12 pictures a second and each is held for two
  frames of the 24 fps delivery (`look.stopMotion` or `--stop-motion 8|12|off`). Captions,
  slates and titles stay smooth.
- **Grain**: a little live grain (`look.grain`, default 0.3 in cinematic) like a camera filming
  the set.
- **Slate and end title**: a scene heading becomes a small time / place chip in the corner
  (`shot.slate`), and the film's title lands over the last picture (`spec.endTitle`).

## Physical comedy

- **Faceplants never fall into the lens.** On an open floor the director picks the fall: across
  the frame in profile, or diagonally away from the camera, onto free floor clear of anyone
  still standing. If an onlooker would hide the fall, the camera swings to the faller's side and
  looks down from a high angle. The body on the floor is framed whole.
- **Head-desk at the build table.** A minifig standing behind the workbench folds face-first
  onto the bricks instead (`headdesk`: legs planted, arms flopped forward, one small rebound),
  in full view of the two-shot.
- **Entrances stay in view.** A minifig that enters is never parked straight behind (or in front
  of) someone already on the set, and walks into a frame that waits for it (`camera.hold: "end"`
  composes the shot on where everyone ends up); an exit walks out of one (`hold: "start"`).
- **Walks go around people.** A walk whose straight line would pass through or right behind
  someone curves downstage of them (`viaPos`, a point the walk passes halfway).
- **A beat's own way in**: `transition=smash_cut` (or `dip_white`, `whip_left` …) on a beat cuts into
  its shot that way, for example `[gag bob faceplant transition=smash_cut sfx=clatter]`.

## Inserts

`size: "insert"` with a stage target as the subject shoots the piece alone: minifigs between
the lens and the piece or standing within a unit of it are left out of that shot
(`keepActors: true` keeps them).

## Gates 11–13

- **11 Cinematic grammar** (part of the verdict): hook within 3 s, an establishing shot per
  place, shot-size variety, no jump cuts, dialogue shots long enough to read, camera language,
  smooth motion, no over-long static takes, sane average shot length.
- **12 Shareability** (advisory): a character readable in the opening frame, hook text,
  captions, sound, pacing, close-up share, an ending that invites a comment.
- **13 Story arc** (advisory): an opening question, the first trouble early, something new
  every few seconds, turns somebody reacts to, a strongest moment late, an ending that does
  not run on.

Borrow story shape and attention thinking from films you like, not their templates: the
director gives structure; the gag and the characters are yours.
