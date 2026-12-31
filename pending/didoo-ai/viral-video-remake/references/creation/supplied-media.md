# Supplied media

## Quick find

[Inspect supplied media before planning](#inspect-supplied-media-before-planning) ·
[Supplied material](#supplied-material) ·
[Prepare for the MCP asset store](#prepare-for-the-mcp-asset-store) ·
[When a supplied thing is absent](#when-a-supplied-thing-is-absent)

Read this when the task supplies a picture, video or audio file. The plan names every material it
uses by **material id**, never by path and never by the URL it arrived with. This page covers what
each supplied file becomes.

**A presenter picture is not a material.** It enters the plan as `character[].avatarId`, and a take
that needs it names `generation[].references[].character`; a plan with no `character` casts no
avatar-backed presenter, and the task's presenter images do not become model inputs on their own. A
retained reference clip still carries its own performer. One avatar may carry several pictures, and
its `character` reference resolves to all of them: a take whose shot shows more of the
person than a face — hands at work, a body — may attach the pictures that show it, and the delivery
message says what each one supplies. The validator reports such an extra as a warning rather
than a refusal, so a count never decides which picture to drop. Several separate pictures are fine. A
single sheet with labels baked into the image, such as a profile sheet with several panels, is not a
presenter reference as it stands: crop to the panel the shot needs and remove the labels; stop only
when no clean crop exists.

The `avatarId` is the user's to supply or confirm; if none is supplied, ask, and do not create, edit or
delete an avatar.

## Inspect supplied media before planning

Inspect a supplied still only when it will be placed over another picture: a logo or wordmark, a
product or person cutout, a sticker, or another transparent overlay. Full-frame footage, scene
photos, screenshots used as cards and model-only references need no alpha check.

Decide the role from the plan and the user's wording, not from the filename. For an overlay
candidate, open its alpha channel before the plan promises an overlay. A flat field of any colour
stays opaque: black, white, grey and green are not transparency, and lowering a Clip's opacity
softens the rectangle without removing it.

When the asset needs transparency and has none, choose one of these: prepare it locally into a
transparent file (ffmpeg, Pillow, or keying through a local tool) and use that prepared file as the
material;
place it on a card whose field matches its own; set the brand as authored text; or ask the user for
a transparent version. Local preparation produces a material whose bytes the plan references — it
does not replace the Didoo service for composition, Timing, typography, transitions or rendering. Judge the
prepared asset on the brightest frame it will cover, not the darkest.

A complex scene background is not a cutout candidate: keep that picture in a Frame instead of
promising a transparent subject.

## Supplied material

The first message names every supplied file with a URL and a file name; the task may also give an
id for it. **One flow covers every material this plan names**: take it into the working directory
and prepare the rendition — **short edge ≤720 pixels**, and for a model video at least the
provider's total-pixel floor — then write those bytes at `materials/<id>.<ext>` and write that id in
the plan. When the task gives no id, choose a stable local id for the bytes; it must meet the
filename constraints in [plan values](plan-values.md) and is the material's name throughout this
plan. The id is a local label for the file, not a stage-1 service lookup: stage 2 reads the file
by id and uploads it into the user's asset store, and the request copy uses the returned assetId.

Material the task already named by id uses that id **only while the id names this same material and
its bytes are in `materials/`**: a frame or a track taken from it is a different material and gets
its own id. The id does not skip the rendition: a picture or video whose short edge is above 720 is
prepared down; the bytes in `materials/` are always the prepared bytes.
A model video below the total-pixel floor is a defect: report it or use a source that clears it;
never upscale a reading proxy to pass the check.

**A supplied product picture often contains text; use it as supplied.** Badges, prices, labels, logos
and interface chrome are already part of the input and need no cleaning. The rule against **added**
readable text in [plan values](plan-values.md) governs what the generated picture adds, not what a
supplied picture already contains. Prepare only the rendition the flow requires.

**The plan never carries a path.** The bytes live in the working directory's `materials/` directory
as `<id>.<ext>`; stage 2 reads that file and uploads it. If the file is missing, no id exists; never
substitute a path or an invented id, which would read as a complete plan and place nothing: plan
what you do have and leave that slot's gap visible, or stop and report the id. Never write the URL.

## Prepare for the MCP asset store

At stage 2 the plan's bytes are uploaded to the user's Didoo asset store. Only the user's own
`AVAILABLE` assets are valid render inputs. The plan keeps its local material id; the request copy
uses the returned assetId only inside `material` objects. The mapping is execution state, not a plan
field.

The asset service accepts these fixed types for plan materials: `image/png`, `image/jpeg`,
`video/mp4`, `video/quicktime`, `audio/wav`, `audio/mpeg`, `audio/mp3`, `audio/mp4` and `audio/aac`.
Convert any other type to an accepted one before upload; never rename a file to claim another type.
There is currently no file-size limit, so do not downscale or split a material solely for upload.

Upload creation is not idempotent, does not remove abandoned `INIT` assets and does not deduplicate
files. [Generation requests](generation.md#upload-the-materials) owns the upload, mapping and retry
flow.

Which field carries the id follows from what the material is for, not from how it arrived; a task
that names the part a file plays has already answered it:

| Supplied thing | Role | In the plan |
| --- | --- | --- |
| image, video or audio the user wants to see or hear | placed material | `components[].material` with the kind it is (`image`, `clip` or `audio`) |
| presenter or product picture | presenter is an avatar; product is a model input | presenter: `character[].avatarId` + `generation[].references[].character`; product: `generation[].references[].material` (`kind: "image"`) for a take, or a placed `components[].material` (`kind: "image"`) named by `placeholder.references[]` for a generated still |
| the reference video | read; may be a model input and/or placed | model input: `generation[].references[].material` with `kind: "clip"` + `sourceTime`; placed: `components[].material` with `kind: "clip"` + `sourceTime` — either way the material copy has a short edge of 720 pixels or less |
| a stretch cut from the reference | placed material you produced; a clean frame of the product the brief keeps can also be a product image reference | `components[].material` with `kind: "clip"` + `sourceTime`, or `kind: "image"` for one frame; that product frame follows the product-picture row above |
| the reference's own music (kept by default) | placed material you produced | `components[].material` with `kind: "audio"` (`type: "sound"`), with `sourceTime` and `level` |

A video used for motion also supplies its performer and world; state in `desc` what each reference
supplies and carry the identity source when the person changes (`reference-video.md`).

## When a supplied thing is absent

The task names its fields whether or not it fills them. An empty field is the task saying it supplied
nothing, and the plan states the gap instead of inventing a value for it. It is not permission to
author, synthesize or download an audio, image or video the task lacks: preparing or extracting a
supplied file is allowed, but a requirement for absent material is recorded as a gap.

| Supplied thing | Empty or absent means | What the plan does |
| --- | --- | --- |
| presenter (`avatarId`) | no avatar-backed presenter | keep the role with `avatarId: ""` only when it has no speaking turns; that role neither appears nor speaks, and no take may reference it. Do not attach lines to it. This does not remove a performer that a retained reference clip carries |
| product picture | no product picture supplied | describe the product from the task's facts. If the brief keeps the reference's product and the work needs its look, a clean frame of that product cut from the reference may be prepared and carried as a product image reference; the frame is a look input for that shot, not a product claim. Name a product reference in `desc` only when the plan carries that input |
| product description | no claim to make | claim nothing the supplied facts do not show; a reference frame used as a product image supplies the look in that shot, not a product claim |
| reference video | no reference to read | plan from the brief and the supplied material; nothing is decomposed |

A supplied voice performance decides the words and the timing of its passage. Transcribe it through
the task's Didoo MCP transcription capability to get its real wording and word times, write those
words into `turns[].text`, keep
that passage's picture reserved with `placeholder`, place the audio with a `sound` component whose
material is that material id, take the passage's `duration` from the audio itself, and add no speech
generation for that passage.

If that audio is longer than the model's maximum request and the passage's picture is a take, one
request cannot cover the picture; stage 2 tiles the picture's span with several takes, while the supplied audio stays one clip
and is not split. [Wording and time](script-and-time.md) owns the sizing decision. Trim the
audio's tail only when it carries no speech (the transcript's last word ends before the cut); do not
let the take end early into the backdrop without disclosing it.

Music shorter than its window falls silent rather than looping; longer music is cut at the window.

When a supplied clip's audio is reused as the film's whole bed, read its level from the 0.25–0.5 s
envelope as [`reference-video.md#read-the-music-track`](reference-video.md#read-the-music-track)
describes, keep `evidence/levels.txt`, and use that level; do not guess it from the source clip's
loudness.
