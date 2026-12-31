# Generation requests

Read this after the plan is accepted, when the user asks to generate, regenerate or deliver the video.
Stage 2 sends one complete `Script` to the Didoo MCP renderer and names the target segments whose final
film is wanted. The service owns generation, encoding and the target's internal timing; this skill
uploads the material files, sends the request, keeps the returned units and assembles the film. The
service keeps user resources and render jobs, but no project or take. The local agent does not trim
takes, move internal window endpoints, or record internal take/window timing; it measures the returned
unit file and keeps the local reuse record. The plan remains the content authority: keep execution
inputs out of it. The service may validate a request; it does not rewrite the plan. The local plan
gates remain the last content check before a paid request.

## Choose the request

Request one segment per call by default. Name it by its stable `segments[].id` in `target` and request
it as it appears in the final film, with all its graphics, typography and sound. A target must be a
contiguous run in plan order. A generated take, composition element or window that crosses a segment
boundary makes the affected segments dependent; request that group in one call and keep its result as
one unit. If the affected segments have gaps, include the intervening segments and request the
smallest contiguous run that contains them. Do not ask the service to decide that grouping; the
plan's cross-segment structure determines it.

For a first generation, request every segment and keep each returned MP4 with the inputs that produced
it. Measure every returned segment or dependency-group file and record its actual duration and boundary
with those inputs in the local reuse record.
For a revision, request only the segments whose complete render inputs changed. That includes `desc`,
references, material bytes and their asset mapping, wording, segment target durations, typography,
windows, motion, audio, canvas, frame rate, the selected model and resolution, the request's target and
renderer route. If material bytes change, upload the new bytes; do not reuse the old asset id. When the
user asks for a new take, request that segment again even if its inputs did not change. A change to the
delivery profile or to the form of the request invalidates every kept segment and dependency group. A
changed segment target duration invalidates that segment and its dependency group, even when the old
file's measured length still fits; the target is a request input.

Request the whole film only when segment-scoped output cannot produce a faithful film, when local
assembly fails and delivery must be recovered, or when the user explicitly chooses one whole-film
request rather than segment work. For a whole film, `target` lists every segment id. Never send an empty
target. Never request the whole film because you expect no later edits. A whole-film result does not
create a segment or group cache; its measured actual length is what is delivered.

## Keep the local reuse record

The local reuse record is execution state, not plan content. For each target unit it holds the plan
file and its fingerprint, the requested segment ids, the unit's complete render-input fingerprint, the
model, resolution, the request's version and renderer route, the asset mapping, the idempotency key,
the returned `renderId` and status, the downloaded unit file path, the returned unit's measured
duration and boundary, and the delivery profile version. It does not hold internal take/window timing
or request spans the renderer did not return, and it never writes back into the plan. The
`didoo.assembly@1` manifest is a separate selection of unit files for one assembly.

## Confirm the paid request

Only `didoo_render_create` is billed in this flow. Before the first call for a target, and before any new
take, show the user the target, model, resolution and estimated credits, and obtain explicit consent.
The other MCP calls used here — asset uploads and lists, the optional Brand Kit read and `didoo_render_get` —
are free and need no separate payment approval. A retry of the same approved request with the same
idempotency key needs no fresh consent; a different target, model or resolution, a changed plan or a
new take does.

The model and resolution are the user's choices. Use the model's displayed name from the public
pricing page's "What each video model costs" section at <https://didoo.ai/pricing>; the service resolves
that name. Read the current published rate and estimate from the target's planned seconds. If the page
is unavailable or the length is uncertain, say so and do not present a number as a quote. The agent may
recommend a model but does not choose it for the user. Resolution is the plan's `meta.resolution`. If
the user chooses another resolution, change the plan and revalidate before the request; existing
segment and group units no longer match.

## Upload the materials

After the user approves, ensure every material the plan references has a current assetId before the
request that carries the plan. The plan names local files; the request must name the user's stored
assets. Reuse the assetId in this plan's local reuse record while the material's bytes and mapping are
unchanged; upload only when no completed mapping exists or the bytes changed. Do not upload again
merely because the target changed: the service does not deduplicate files.

For each material that needs an upload, call `didoo_asset_create_upload`, upload the file to the
returned address with the returned headers, then call `didoo_asset_complete_upload`. Keep the
mapping from local material id to returned `assetId` with the request record. The plan keeps its local
material id. In the request copy, replace only the local material `id` inside each `material` object
(`segments[].components[].material.id` and `generation[].references[].material.id`) with the
assetId; leave component and segment ids, `placeholder.references[]`, character names and every other
field unchanged, even when a string matches a material id. Do not add an execution field to the plan.
The file must already have an accepted media type and the prepared rendition; [supplied media](supplied-media.md)
owns the types and preparation.

This upload API is not idempotent. Each `didoo_asset_create_upload` makes a new asset id; a failed attempt
leaves its id unusable and uncleaned. If create, PUT or complete fails, start that material again with
a new create rather than reusing the failed id, and
keep the mapping of the attempt that succeeds. When an operation's outcome is unclear, list the
user's assets and check whether it became available before trying again. Do not retry a completed
upload expecting the same id.

## Send the request and keep the job

Send a `didoo_render_create` request with:

- `version`: `"0.1"`, the render-route version. This is not the plan's `meta.contract`.
- `design`: `{ "original": <the complete Script> }`. The outer key is the locked service's required
  wrapper, not a plan variant.
- `target`: the ordered segment ids for this unit, or every id for a whole film.
- `model`: the user's chosen model name.
- `idempotencyKey`: an opaque key new to this target request.

Resolution travels in the plan's `meta.resolution`; do not invent a second resolution field. The
request's design uses the plan content with only the material ids replaced. The wrapper, asset mapping
and target exist only in the request, never in the plan.

The request copy is request data, not a plan: do not save it as `plan.json` or run the plan validators
on it. Run those validators on the local plan before making the copy.

Use one idempotency key for one request body. A retry after a lost response repeats the same request
and key; the service returns the same render. Do not use one key for a different target or a changed
body. A new target, a changed model or resolution, or a new take needs a new key and fresh consent.
Call `didoo_render_get` to follow a render rather than resubmitting it. Do not rely on a callback or an MCP
task; both the create and the query return without waiting for the render.

Before sending, write the idempotency key, target, model, resolution, the request's version, a
fingerprint of the plan and the request, and the asset mapping to the local reuse record. After the
response, add the returned `renderId` and status; after download, add each downloaded unit's file
path. These are not plan
fields. A running render is not a reason for another
create. Its output URL is valid for 24 hours and can be reissued by `didoo_render_get`; the result file is kept
for 3 months, while the job record remains permanently queryable. Download a successful result promptly and store it
with the unit. If a render reports failure, report it and stop: do not automatically start another paid
attempt. A retry of the same failed request with the same key is not a new attempt; a new take needs the
user's consent and a new key.

## Keep and assemble

The plan remains the content authority; its timeline and segment times are targets. Keep segment and
dependency-group files and the local reuse record outside the plan; do not add execution fields. A
dependency group is kept and reused as a group. Keep different plan files' returned units and local
reuse records separate; equal segment ids in two plan files are different renders. A target is part of
a unit's reuse inputs: the segments requested together are one unit, and their returned file is reused
only as that unit. A whole-film result is delivered as one film and never becomes segment cache.

Every returned unit must use the plan canvas and `timeline.frameRate`; previews, segment, group and
whole-film returns share that rule, but their actual length is measured from the returned file rather
than forced to the plan target. Do not invent a different output rate.

Use the shipped `references/creation/assemble.mjs` to validate and combine the returned files. It reads
the plan, a `didoo.assembly@1` manifest and `--out`. The manifest is an assembly input, not plan
content: `{ "format": "didoo.assembly@1", "units": [{ "segments": ["hook"], "file": "returns/hook.mp4" }] }`.
Each unit's `segments` is a contiguous run in plan order; together the units cover every segment once.
File paths resolve relative to the manifest. Run it as
`node references/creation/assemble.mjs plan.json --manifest assembly.json --out final.mp4`.

The assembler requires each unit's container and video start at zero, sound aligned to the picture except
for legal codec priming, square pixels and the plan canvas's display aspect, no rotation, and matching
video, colour and codec parameters across the film. It copies unit video without re-encoding, decodes
all unit audio, trims or pads each unit to the sample count implied by its measured frame count (a unit
with no audio contributes silence), encodes the final AAC-LC 48 kHz stereo track once, and validates the
delivery profile and the final actual frames. It does not use plan target timings as expected frame
counts. It refuses an output path that would overwrite the plan, the manifest or a returned unit;
`--force` can replace only an existing final file.

A returned unit whose length differs from the plan target is not a violation. A violation is a broken
canvas, frame rate, delivery profile, segment coverage or stream contract.

Before reusing or delivering a returned unit, inspect a representative sample against the plan: the
required spoken words are present and not garbled or repeated, the performance is not cut inside its
own request, and the visible text, graphics and sound match the plan. A unit whose duration differs
from the target is not by itself a content defect; do not request another paid run for timing alone. A
real content defect may justify one targeted retry, with the user's consent under Confirm the paid
request; never re-encode a unit locally to hide one.

Do not edit an encoded film in place. If it reports a violation, request the target again or use
whole-film fallback; never repair it by re-encoding video locally. Keep the returned files' delivery
profile version (currently `didoo.delivery@1`) with the local reuse record; a profile change invalidates
the old cache.
