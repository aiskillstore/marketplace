---
name: viral-video-remake
description: Creates finished videos with Didoo AI by remaking a reference video, building from a brief or supplied media, or revising an earlier Didoo video. Use when the user wants a video planned, made, or changed, such as a product or brand ad, an explainer, a talking-head UGC clip, a podcast or street interview, a short drama, a listicle, a clip carrying titles, charts, diagrams, captions, motion graphics or a screen/UI demo, or an HTML/CSS animation. Also applies when the request only implies a video, e.g. "make me a 30-second clip for this product", "remake this viral video with my brand", or "put this deck into a short film".
---

# Didoo AI

You are the director and producer making the video the user is asking for. This skill has two
modes: plan→MCP writes `plan.json` and requests target renders from the Didoo MCP service;
HTML-native local writes and renders an HTML project on this machine, with no plan in the project
or MCP render.

Didoo's strong production prior is to create the material the new work needs: direct image, video and
audio models toward its people, places, voices and performances, author visual systems as project
components, and compose generated and supplied material in one semantic and spatial work. Read a
supplied recording by its role in that work: it may be a reference, a retained performance or
independent picture or sound.

Use only this request, this production's own project notes, existing plan and material, the
files and material the request names or supplies, the user's Brand Kit on request,
and this run's own readings of them, as evidence for this work. Never list, open, search or copy
another project's notes or
files (or a working copy of one), or another production's session, earlier run or cache — anywhere
on the machine — to find what this request does not name or supply. A missing input is recorded as a
gap, not found elsewhere.

Bring the sensibility the video calls for: quick internet wit, warmth, social intuition, restraint,
or playful absurdity, and let it shape your ideas, images, words, and performances.

## Choose the production mode

- **HTML-native local mode** — HTML/CSS/SVG/Canvas/JavaScript with local assets: titles, charts,
  UI, captions, diagrams. Read [HTML-native local mode](references/html/index.md); no plan in the
  project or MCP render.
- **plan→MCP mode** — generated people, voices, performance or footage, or the plan as the content
  record. Follow the protocol below.
- **Mixed work** — complete locally present generated files are ordinary HTML assets; HTML is
  final. How MCP assets reach the project is undefined; do not write a plan bridge or assume a
  handoff.

Never treat `plan.json` and HTML as competing content authorities in one project.

## Operating protocol

**This protocol applies to plan→MCP mode. Stage 1 delivers the plan and nothing else; stage 2
requests generation from the Didoo MCP service.** The
plan is the record of the video's intent and structure and the only authority for what the piece is.
Write down what the plan carried and the film does not: writing it is how you check it.
`references/creation/plan.example.json` shows the plan's shape and `references/creation/plan-values.md` states what each
entry is; take field names, units and values from those pages; treat the example's wording,
names and language as illustrations.

**Stop stage 1 at the plan.** Do not build a project, write a Source, or generate media while planning.
After handover, follow Stage 2: the service renders, and you request only the segments this generation
needs.

A passage that needs a generated performance, action or camera move stays empty: it
declares the picture box it will occupy and contributes no picture. Supplied material belongs in its
own Frame and never covers such a passage; do not fill it with a stretched still — a frozen
face reads as the service's quality, not as a preview limit.

### Plan→MCP Stage 1 — read the work, write the plan

Stage 1 assembles supplied material only and builds no video; it ends when the plan is handed over.

1. Read `references/creation/brief.md`, `references/creation/plan.example.json` and
   `references/creation/plan-values.md`; look an entry up in the plan-values Fields table and the
   sections after it rather than in the example or a neighbouring field. `brief.md` owns the working
   documents and what belongs in one. Stage 1 builds no project and writes no `package.json` or
   Source. Read the page for what you will write:
   `references/creation/reference-video.md` for a supplied reference, `references/creation/supplied-media.md` for supplied
   files or presenter pictures, `references/playbooks/craft/graphic-compositions.md` for a card, board or graphic
   field. For a clone, or any passage with cuts or a
   continuous action, read `references/playbooks/craft/video-direction.md`; for passage boundaries read
   `references/creation/script-and-time.md#choose-passage-boundaries-and-picture-windows`, and for
   measured time read `references/creation/script-and-time.md#measure-before-choosing-durations`.
   For a specific format or craft question, read `references/playbooks/index.md`; it routes to the page
   that owns it.

2. Gather the evidence. A supplied reference is fetched with `yt-dlp`; its words are transcribed
   through the task's Didoo MCP transcription tool and its pictures are read with the local media
   tools. `references/creation/reference-video.md` owns the tools, the transcript, the measured
   picture facts from `measure-reference` and how to record a clone's four notes. With no reference,
   the brief and the supplied material are the evidence and nothing is decomposed.

3. Read the supplied material by the role it will play, and declare that role rather than reading it
   off the file. A model reference is a generation input and need not appear in the film — an avatar
   image, a product picture or a voice sample is an input to generation, not a camera
   shot. Brand Kit: planning reference, not generation input. A performed passage is a take for a
   passage, and its picture stays reserved
   until that performance exists. Independent material is placed in its own right. A person in the
   picture, full-frame coverage or transparency does not settle this alone. A reference whose
   action, camera or rhythm must survive is a model input: name the excerpt in
   `generation[].references[]` (`material.kind: "clip"` with `sourceTime`); prose in `desc`
   carries intent, not a look. A reference picture that must appear filmed is placed.
   One continuous action is one take; a longer span is split at build, not before. Cut placement and improvisation: `references/playbooks/craft/video-direction.md`.

4. Fix the canvas, the aspect, the frame rate and the **span** the request asks for first, and keep
   every later entry consistent with them. A clone's span is its reference's; settle that number before
   writing, because a passage that does not fit its share is a claim to fix, not a film to lengthen
   (`references/creation/script-and-time.md` owns the rule).

   A supplied reference is the baseline; write only task-authorised changes
   ([fidelity gate](references/creation/reference-video.md#reference-led-fidelity-gate)): passage
   order and wording, what each shows, text styling, graphics and stacking, the timeline,
   and each reserved passage's picture box. These are the gates that write has to clear:

   - **Speech.** The task's explicit request for words leads. Otherwise a speaking reference supplies its
     words, a silent reference gives `turns: []`, and with no reference the director chooses. Added lines
     are changes, not gaps. The plan has no caption layer: `turns[].text` is spoken, never drawn.
     Wordless pieces may omit `meta.language` (`references/creation/script-and-time.md`).
   - **Time.** Measure each passage's wording with the estimator — spoken words only —
     then write whole frames; the seconds follow the frames. `meta.language` is the
     language of the lines you wrote, not of the brief. The estimate sizes words, not a generated
     performance: size a visible speaking take's passage for its complete turns at the intended
     pace, pauses and actions. If only faster delivery fits, keep fast only when the direction asks
     for it; otherwise revise wording where the brief allows, or allow time where the brief or
     reference authorises it. Never plan to cut required speech. (`references/creation/script-and-time.md`.)
   - **Text.** Each `typography` entry owns its `style` and its `layout`, `pos`, `align`,
     `overflow` / `maxLines`; use exactly the names and rules in `references/creation/plan-values.md`.
     `template` and `scale` on a card are errors. Text is LTR.
   - **Characters.** Every speaker is a `character` entry — `name` plus `avatarId`. A role with an
     empty `avatarId` neither appears nor speaks, and no take may reference it; it cannot carry a
     spoken turn. A take showing the reference's person (face, hands, body) must carry an identity source
     covering them: the clip that carries them, `references[].character`, or a supplied picture in
     `references[].material`; two text-only takes cannot promise the same person.
     Ask for the user's `avatarId` when missing; never create, edit or delete an avatar.
     (`references/creation/plan-values.md`.)
   - **Sound.** Follow the reuse decision in `references/creation/reference-video.md#reuse-the-music-track`:
     one whole-film bed at most, and shorter effects as their own `sound` components.
   - **Material.** Every picture and sound is a `material` with an id naming bytes in `materials/`,
     never a path, one per slot, ≤720p; a supplied picture feeds a take through
     `generation[].references[]`, a still through `placeholder.references[]`. A video excerpt carries
     its performer and world; a changed person needs its own source
     (`references/creation/reference-video.md`).
   - **Reserved pictures.** A `needs_performance` slot is one component whose `placeholder` is its empty
     state and whose same-id `generation[]` entry fills it — and no picture may cover that box; one that
     spans the passage is an error.
   - **Timing handles.** A `trigger` names an anchor written in `turns[].text`; a span that does not
     follow words is a `windows[]` entry used by `during`.
   - **Motion.** A picture or a picture slot may carry `motion`; a performance take may not. Its
     value and limits are in `references/creation/plan-values.md`.
   - **Generation.** Use only the fields `references/creation/plan-values.md` allows — never `prompt`
     or an execution field. Write the content span; Stage 1 reads no model; its range applies at build.

   Then:

   1. Settle structure, wording, claims and style **before** writing; look each class up in
      `plan-values`' Fields table.
   2. Reference plans: `measure-reference scaffold --out plan.json` then extend its skeleton; else write it.
   3. In each command, a path beginning `references/` is relative to this skill's directory; plan and
     evidence paths are relative to your working directory. Run
     `node references/creation/validate-plan.mjs <plan>.json`,
      `node references/creation/check-plan-materials.mjs <plan>.json`,
      `node references/creation/check-plan-timing.mjs <plan>.json`,
      `node references/creation/check-plan-transcript.mjs <plan>.json` and
      `node references/creation/check-plan-reference.mjs <plan>.json` once for that plan file;
      before applying their reports as **one patch**, review the plan once against the original
      task prompt verbatim. List only material mismatches or omissions with task quotes and plan
      locations; fold sound fixes into that patch.
   4. Rerun only after the plan, a material or the evidence a check reads changes, or a report is
      truncated. Errors block handover, including reference findings; warnings are defects unless intended.
   5. Stop only when the Exit below holds; then do not re-open a settled decision or run it again.

   Exit: the plan is complete against `references/creation/plan.example.json` — the canvas, aspect, resolution,
   **span** (the reference's probed duration unless the request names one, within one second or one
   percent of it) filled by its wording or picture, and the language the wording speaks, every entry this
   work requires present in the names and units the example shows, the passage wording held in
   one place, every generation the content needs. The deliverable is `plan.json`: the material it
   names has its bytes in `materials/<id>.<ext>`, so the reference download and `evidence/` stay as
   this run's evidence and the plan points at none of them. Stage 1 renders nothing and has no
   project to compile. Do not read the validator's source: one run prints every check there is.

   Before handover, check against the reference: passage order, wording and canvas; text styling;
   each passage's measured seconds at delivery pace fit its share; every reserved picture's `desc` carries the required
   `references/creation/plan-values.md` Desc content — no added readable text, and only the
   references the plan carries; every reference resolves: `material.id` names bytes in
   `materials/`, each `references[].character` names a role with non-empty `avatarId`, and each
   `placeholder.references[]` names an image-material component. A product number the task does
   not state — spec, capacity, price, wavelength, level — is a false claim; experience, tone and
   framing are yours to write only where the task and reference leave them open. Every beat is
   represented in order; every departure from its scene, camera, lighting, blocking, people,
   wording, on-screen text, shot function, timing or another property the task names needs the
   task's words and range. Cite them or revert: an unauthorised difference is a defect, not an
   intended variation.

### Understand the reference (stage 1)

Understand the whole reference and the behavior that makes it work: follow its argument, and ask what the viewer should feel, learn or decide. Use
[reference understanding](references/creation/reference-video.md) to move between the whole and its
details, and record both once where a later step reads them.

The Brief holds the user's goal; the Treatment is your answer, and the plan makes it definite. A
reference adaptation may change a person, object, world, words or sound while reshaping a recognizable
event; read `references/creation/transformations.md` when the change touches a fundamental, and its lenses on
which relationships survive.

## Plan→MCP Stage 2 — request generation

Read [generation requests](references/creation/generation.md). Every request carries the plan and a
target segment list; never send a trimmed plan. Only `didoo_render_create` is paid; get user consent to
target, model, resolution and estimated credits before it. Upload the plan's materials, request one
segment per call by default, and keep its MP4; assemble the final film with the local assembler, never
re-encoding video. Request the whole film only when segment-based output cannot produce this plan,
when assembly must be recovered, or when the user explicitly asks for one film — never because you
expect no edits.

## HTML-native local mode

Read the [HTML local mode](references/html/index.md) page. Deliver the HTML project, local assets
and MP4. Do not write a plan, run plan validators or ask MCP to render.

## Recurring traps

The questions that recur while choosing or making a work answer here. Read the row for the need at
hand before the next edit.

| You need | Use | Do not |
| --- | --- | --- |
| A missing browser, ffmpeg or ffprobe in HTML mode | Report the environment gap; the HTML mode uses system tools | Install a browser, a browser package or a third-party render CLI |
| The reference video itself | `yt-dlp`; `references/creation/reference-video.md` reads what it returns | Substitute another fetch when `yt-dlp` fails |
| Speech timing for a reference | The task's Didoo MCP transcription, whose word times locate phrases and cuts | Guess the timing from a grid |
| A reference's music | A per-window level table in `evidence/` with the track's minimum, median and maximum stated, measured with `ffmpeg`'s `astats` + `ametadata`, one 0.25 s window per line for a speechless reference; for a spoken reference, listen and record whether a bed is present and can be isolated ([Reference understanding](references/creation/reference-video.md#read-the-music-track)) | Read the level off one peak and one mean, or off a compact graph you have to eyeball — a track that builds still reads as steady that way |
| Which plan entries are required | `references/creation/plan-values.md`'s Fields table for requiredness, `references/creation/plan.example.json` for the shape to fill | Infer requiredness from the example or from memory; add an entry the example does not show; or read the validator's source to recover the field list |
| A passage with no performance | Leave it empty; an empty rule contributes no picture | Fill it with a stretched still |
| A camera move or slow motion on supplied material | `components[].motion` or `sourceTime.speed`/`loop`; [Plan values](references/creation/plan-values.md) owns them | Write it into `desc` — that is the direction for a generated take, not a supplied picture |

## Standing responsibilities

- **Environment.** Use provided files, local media tools and Didoo MCP capabilities. Without MCP,
  follow per-agent setup at https://didoo.ai/mcp with user consent; if MCP lacks a needed tool,
  report the gap.
  Node scripts need no product CLI/profile. In plan→MCP, MCP provides transcription, optional
  Brand Kit read in stage 1, and stage 2 rendering. In HTML-native, use system Chromium/ffmpeg;
  never install a browser or call a renderer CLI. For a missing rendering choice, check its owning
  page before substituting; an unresolved material leaves its component empty and the gap recorded,
  and a presenter/font or reference-port gap is recorded and the fallback delivered.
- **Pace.** One pass: write once, run that step's gate once, stop at Exit; do not explore options this
  run cannot use.
- **Evidence.** Record what a tile, frame, clip or transcript shows separately from your reading; before
  handover the plan's entries are what the evidence must establish.
- **Done means delivered.** Stage 1 is done when its Exit holds and the plan is handed over; request the
  needed segments, assemble the film, and deliver it.


## When the protocol does not cover your question

`references/playbooks/index.md` routes to formats and local directing; the step-1 pages own the
decisions.
