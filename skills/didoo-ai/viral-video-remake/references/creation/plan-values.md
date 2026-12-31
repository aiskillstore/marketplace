# Plan fields and value sets

## Quick find

[Fields](#fields) · [Frame rate](#frame-rate) · [Desc content](#desc-content) · [Motion](#motion) · [Source time](#source-time) ·
[`typography[]`](#typography-a-look-plus-geometry) · [Font whitelist](#font-whitelist) · [Values this protocol owns](#values-this-protocol-owns) · [Language](#language) · [Currency](#currency)

`plan.example.json` gives the shape: replace its `<...>` slots; its values are illustrations, not a
legal plan. Its top level is one **Script**; a plan file is one buildable version, so several versions
are several plan files. The Fields table below says what each entry is, whether required, what it
means and where it sits in the JSON.
The sections after it give the closed value sets some entries take; take them from this page,
never from memory.

## Fields

What each entry is, whether it is required, and what it means.

| field | required | meaning | where |
| --- | --- | --- | --- |
| `meta` | R | Film identity: title, aspect, resolution, language. | `top level` |
| `segments` | R | Ordered passages, at least one. | `top level` |
| `timeline` | R | Frame rate and total length target; timing lives in the segment tape and `windows[]` endpoints as plan targets/initial layout. Fixed authored times and user audio are exact; generated speech is a plan target. The renderer owns actual execution timing; the local reuse record's timing evidence is only the returned unit's measured duration/frames, not in the plan. | `top level` |
| `backdrop` | o | Colour behind areas a passage leaves empty. | `top level` |
| `typography` | o | Standalone text entries, each with its own `style` and windows. | `top level` |
| `character` | o | People and voices; `name` is the role key and `avatarId` the backend avatar entity. Avatar-backed only when the user supplies an `avatarId`; otherwise `avatarId` is empty and the role neither appears nor speaks — no spoken turn or take may reference it (see `avatarId`). Stage 2 resolves presenter image/video and voice from the user's stored avatar only; the plan never carries description/shot/voice/sample. Ask the user for an unknown avatar; do not create, edit or delete an avatar or search host/session state. A voice-only narrator has no visible component; a silent visible presenter has no speaking turns. | `top level` |
| `generation` | o | Video/performance **take** requests declared by the plan; the stage 2 MCP renderer executes them. A `needs_performance` slot has one component: its `id` is the `generation[].id` that produces it, and its placeholder lives on that same component. Generated images and generated narration come from `placeholder`/the character's avatar in stage 2, not from `generation` entries. | `top level` |
| `windows` | o | Named time windows from `from`/`to` endpoints relative to segments, shared by elements' `during`; they may cross segments. These are the plan's initial layout; generated speech and visible speaking performance may be re-timed by the renderer during execution. Actual window positions are not plan data and are not recorded in the local reuse record. A picture-shot window (`needs_performance` placeholder or `material.kind` `image`/`clip`) needs at least 0.5s: 12f@24, 13f@25, 15f@30, 25f@50, 30f@60. Sound-only, typography/overlay and `trigger` windows are exempt. A picture is on screen for its window; `sourceTime` only chooses which stretch plays. Several distinct shots inside one passage are several windows, each bound by its own component (`script-and-time.md#choose-passage-boundaries-and-picture-windows`); one spanning window or an untimed take covers its measured groups as one picture span, not as cuts. | `top level` |
| `contract` | R | The version of the plan contract — always `didoo.plan/2`. Any other value is an error: the skill is installed locally and the service is versioned on its own. | `meta.contract` |
| `title` | R | Film title (`meta.title`). Content. | `meta.title` |
| `aspect` | R | Frame aspect, e.g. `"9:16"`; `:` and `/` both parse. Two positive numbers, decimals allowed (`2.35:1`). Where the package declares `aspect-ratio`, the request takes the closest value the box shows and crops the difference. | `meta.aspect` |
| `resolution` | o | Canvas tier `480p`/`720p`/`1080p`/`4k`; the number is the short edge (480/720/1080/2160), the long edge follows `aspect`. Compute the long edge to the nearest even whole pixel; a tie rounds down. Both canvas edges are even because yuv420p requires it (16:9 at 480p is 854×480; 427:240 at 720p computes 1281 and uses 1280×720). The short edge is the smaller side; absent means `720p`. Stage 2 derives the canvas from this same calculation. | `meta.resolution` |
| `language` | conditional | The language the **wording in this plan** speaks — the lines you wrote, not the brief, the request or the interface. From the closed set in [Language](#language). Required when any segment carries spoken wording; a wordless piece may omit it. A code outside the set is not available in this deployment. | `meta.language` |
| `frameRate` | R | Integer frames per second from the set in [Frame rate](#frame-rate) — the only frame-to-second conversion. | `timeline.frameRate` |
| `end.frames` | R | Total length target in frames. | `timeline.end.frames` |
| `end.seconds` | R | The same target length in seconds; frames are the truth and seconds follow them. | `timeline.end.seconds` |
| `background` | R | Colour shown where a passage leaves the frame empty. | `backdrop.background` |
| `id` | R | Stable key used by the passage and the progress bar. | `segments[].id` |
| `name` | R | Human-editable passage name; display only. | `segments[].name` |
| `start` | R | Absolute start target `{frames, seconds}`; the passages tile the plan, so it is the sum of the durations before it. | `segments[].start` |
| `duration` | R | Length target `{frames, seconds}`; **at least 1 second**. A segment is a passage, not a shot; a shorter picture change is a shot window. Fixed authored times and user audio are exact; generated speech is a plan target. The renderer owns actual execution; the local reuse record's timing evidence is only the returned unit's measured duration. | `segments[].duration` |
| `turns` | o | May be `[]`: a wordless segment. A turn with no spoken wording is an editing state, not a plan state. `plan.example.json` is spoken; a wordless plan writes `turns: []` and may omit `meta.language`. | `segments[].turns` |
| `components` | o | What the passage shows; a performed or pictured passage needs one; a componentless passage still needs spoken wording or a typography card. | `segments[].components` |
| `role` | o | Speaker; omit for a roleless turn (narration: the execution config's speech model speaks it unless a visible take actually says the words; the plan writes no voice); else it must match `character[].name`. | `segments[].turns[].role` |
| `text` | R | Spoken wording, with inline syntax kept verbatim: anchors (`@name`, `@{name}`, `@name … @/name`). Anchor names match `[a-z][a-z0-9_-]{0,63}`. A bare name takes every name character (a hyphen included), so braces only mark where it ends (`@{a}bc`); a literal at sign is `\@`. A **point** anchor is `@name` or `@{name}` with nothing closing it; adding a close (`@/name` or `@{/name}`) makes a **range**. A name is declared once per plan: a second declaration of the same name is an error. **An anchor sits between words** — after a word and its attached punctuation or before the next word, never inside one: a Han or kana character is one word, a number is one, and every other word keeps its internal `'`, `-` and `.`; an anchor inside a word fails the plan check, because the Script has no address for it. Every turn must carry spoken wording: the writeback drops an empty or marker-only turn, and a passage whose turns are all gone writes `turns: []`. The retired subtitle syntax (`\|\|` cue breaks and `{!word}` emphasis) is refused. In `plan.example.json`, `<...>` is a template slot, not a value; a real plan writes literal wording, an anchor or a real value, and never angle-bracket notation — a literal `<` is escaped as `\<`. | `segments[].turns[].text` |
| `id` | R | Component key; the same-id `generation[]` entry produces the slot. A `needs_performance` placeholder on this component expects that entry — never a second `mock-*` component. Any non-empty string; unique across the plan; no character-set or length rule. | `segments[].components[].id` |
| `type` | R | Free string — `media`, `overlay`, `sound`, or anything else; unknown types must still render. `media` places a picture (`material.kind` `image`/`clip`), `sound` audio (`material.kind` `audio`), `overlay` a `styleId` text instance; an unknown type carries no material. | `segments[].components[].type` |
| `pos` | conditional | Top-left corner as `"x%,y%"` of the canvas. Required for a component with a picture (`material.kind` `image`/`clip`); a `placeholder` uses `frames[]` and a `sound` slot has no geometry. A `styleId` instance may omit it — see `styleId`. | `segments[].components[].pos` |
| `size` | conditional | Extent as `"w%,h%"`. Required for a component with a picture (`material.kind` `image`/`clip`); a `placeholder` uses `frames[]` and a `sound` slot has no geometry. A `styleId` instance may fall back to the typography's `size`; under `point` layout `size` is ignored — the instance draws one unwrapped line, not a full-screen box. | `segments[].components[].size` |
| `z` | R | Stacking order on the one shared scale; larger is nearer. A non-negative integer: positions are integers, so a fraction cannot be drawn, and the scale stays at zero and up. | `segments[].components[].z` |
| `motion` | o | Move/fade of one picture inside its window: `{from, to, anchor, duration}`. Only on a slot that will show one picture: a component with a picture (`material.kind` `image`/`clip`) or a picture placeholder whose `reason` is not `needs_performance`. Never on a performance take (generated from `desc`), a sound slot, an `audio` material, or a multi-panel `frames[]`. A non-empty `trigger` allows only a whole-window motion. See [Motion](#motion). | `segments[].components[].motion` |
| `trigger` | o | Anchor names that open this component's windows; omitted or `[]` means the whole passage. A name is an inline anchor reference, never a declaration: write `@name` or `@{name}` in a `turns[].text` first. Segment, component, typography and window ids are not anchors. A point anchor opens from that moment to the end of its segment; a range anchor opens at its name and closes at its close, even across segments. | `segments[].components[].trigger` |
| `during` | o | Window ids from `windows[]`, one per id. One of `trigger` or `during`; both is an error. Windows may cross segments and be shared; the array is a set (a repeated id counts once). **A `clip` material uses `during`, never `trigger`.** A whole-film sound bed names one window covering the film; `trigger: []` on a component covers only its segment. | `segments[].components[].during` |
| `styleId` | o | Makes this component an instance of that `typography` entry: the window is this component's; the text, style **and `layout`** come from the entry. Geometry is this component's `pos`/`size`; either may be omitted and falls back to the entry's same-named field. Instances omitting `pos` overlap at one place — a legal composition, not an error. Only a text component (`overlay`), never with `material` or a `placeholder`, or a `media`/`sound` type. | `segments[].components[].styleId` |
| `desc` | conditional | The only source of this slot's content direction; required when it has a placeholder or a generation request — there is no second prompt. A generated picture's description must say what [Desc content](#desc-content) below requires; the end of that section covers the copy an authored device draws and the cases with no generation direction. | `segments[].components[].desc` |
| `material` | o | The material this slot shows: `{kind, id}` (`image` a still, `clip` a video, `audio` a sound); `id` is the local material id, never a path or URL — the working directory's `materials/<id>.<ext>` resolves it to bytes. At most one per component, only on `type: "media"` (`kind` `image`/`clip`) or `type: "sound"` (`kind` `audio`). Stage 2 prepares it at ≤720p and uploads it to the user's asset store; the request carries the returned assetId. The plan keeps the local id and carries a size it can promise without measuring. | `segments[].components[].material` |
| `material.kind` | conditional | `image`, `clip` or `audio`. A `media` component takes the first two, a `sound` component the third. The kind decides the rest: a `clip` needs `sourceTime` and exactly one `during` window; an `image` needs no `sourceTime`; `audio` takes no `speed`/`loop`. | `segments[].components[].material.kind` |
| `material.id` | conditional | The material id: a non-empty string without `://`, safe as a file name (no `/`, `\`, NUL, not `.`/`..`), because `materials/<id>.<ext>` uses it. Use an id the task supplies for those bytes, or name the material once; the same material keeps the same id across the plan. **An id exists only when the working directory holds its bytes** at `materials/<id>.<ext>`: a composed string without those bytes names nothing. The uploaded asset's assetId is execution state; the plan never stores it. | `segments[].components[].material.id` |
| `sourceTime` | conditional | Which stretch of the material to use: `{start, end, speed, loop}`. Required when `material.kind` is `clip`; not allowed when it is `image`; optional on `audio` (a trim only). `speed` is source seconds per target second (default `1`); `loop` lets the window choose its own length. Neither is allowed on `audio`. A `clip` needs exactly one `during` window. The [Source time](#source-time) section below owns the rules. | `segments[].components[].sourceTime` |
| `level` | o | Sound only: linear gain, `1` = original level and `0.18` = 18%. | `segments[].components[].level` |
| `placeholder` | o | The slot is deliberately empty, to generate or fill later. A picture slot whose `reason` is not `needs_performance` may be filled by a generated image at stage 2 (the task's image model); it needs no `generation` entry. A `needs_performance` placeholder is the empty state of the same component its `generation[]` entry names. | `segments[].components[].placeholder` |
| `reason` | R | Why the slot is empty; `needs_performance` must have its same-id generation request on this component. | `segments[].components[].placeholder.reason` |
| `device` | o | Which picture device the slot needs (`single_take`, `split_screen_2`, …); a free string and a hint for the component stage 2 builds. | `segments[].components[].placeholder.device` |
| `frames[]` | R | Reserved geometry: where this picture sits; at least one frame. Placement/partition geometry, not the camera framing inside a generated take (that belongs in `desc`). A generated slot yields one picture filling the union bounding box of these frames, placed once — not once per panel; a multi-panel `device` partitions the preview. | `segments[].components[].placeholder.frames[]` |
| `frames[].pos` | R | Frame position as `"x%,y%"`. | `segments[].components[].placeholder.frames[].pos` |
| `frames[].size` | R | Frame extent as `"w%,h%"`. | `segments[].components[].placeholder.frames[].size` |
| `frames[].note` | o | Free note, e.g. `"left viewport"`. | `segments[].components[].placeholder.frames[].note` |
| `references[]` | o | Ordered **component ids** whose source images a generated still sends to the image model — not material ids. Only on a picture slot stage 2 fills with the task's image model (`reason` not `needs_performance`, no `device`, no same-id `generation[]` entry — that makes it a video take, whose inputs are `generation[].references[]`). Each id names a component in the same plan whose `material.kind` is `image`; written order is the model's input order; the count is trimmed at build to the chosen model's port. No `sourceTime`, `character`, clip/audio slot, generated slot or self-reference. | `segments[].components[].placeholder.references[]` |
| `id` | R | Text entry key; a component's `styleId` points here. | `typography[].id` |
| `text` | R | The displayed text, drawn exactly as written: anchors are `turns[].text` notation and do not apply to a card — those characters are painted instead of read. | `typography[].text` |
| `z` | R | Stacking order on the shared scale; a non-negative integer, like every other position on it. Overlapping layers with different content need distinct `z`: equal `z` has no defined order, and the canvas and film may paint it differently. | `typography[].z` |
| `style` | R | This card's own look, a closed value object: `font`, `weight`, `italic`, `fontSize`, `color`, `opacity`, `letterSpacing`, `lineHeight`, `stroke`, `shadow`, `box` — all detailed under [`typography[]`](#typography-a-look-plus-geometry). A card has no delegated look; writing `template` or `scale` is an error. | `typography[].style` |
| `layout` | R | `point` or `area`; no default. Wrapping only: `point` is one unwrapped line and ignores `size`; `area` wraps inside `size` (so it requires `size`). `path` is unsupported. | `typography[].layout` |
| `align` | o | `start` · `center` · `end`; default `start`. Horizontal alignment inside the wrap box: legal only with `layout: "area"`. Writing it on a `point` card is an error. It is layout, not style. | `typography[].align` |
| `overflow` | o | `visible` · `clip` · `ellipsis`; default `visible`. What happens when text exceeds the wrap box; not applicable to `point`. Cards have no capacity warning, so this is the explicit choice. | `typography[].overflow` |
| `maxLines` | o | Positive integer; caps the lines shown with `ellipsis`. With `clip` there is no line cap: stage 2 omits `max-lines`, and the validator warns. Not applicable to `point`. | `typography[].maxLines` |
| `pos` | conditional | The **top-left corner** of the placement rectangle as `"x%,y%"`; required for every typography entry. The frame's other edges come from `pos` and `size`, not a second corner field. | `typography[].pos` |
| `size` | conditional | Extent as `"w%,h%"`; required with `layout: "area"`, optional for `point`. | `typography[].size` |
| `trigger` | conditional | Anchor list opening this entry's windows; `[]` shows it for the whole film. One of `trigger` or `during`; both is an error. Windows resolve as in `segments[].components[].trigger`. | `typography[].trigger` |
| `during` | conditional | Window ids from `windows[]`; one window per id. One of `trigger` or `during`; both is an error. Sharing and crossing follow `segments[].components[].during`. | `typography[].during` |
| `name` | R | role key; `turns[].role` and `references[].character` match it **exactly**. Case-sensitive; whitespace, Chinese and mixed case are allowed; never trim or casefold. | `character[].name` |
| `avatarId` | R | Backend avatar entity id — either empty or an id with no leading or trailing whitespace. Use an id the user supplies or confirms as an avatar; a `material.id` is not one unless the task identifies it as one, and whitespace around an id would not resolve. **An empty string** means the role neither appears nor speaks: no non-empty `turns[].text` may name it (the validator refuses the ghost wording), stage 2 resolves no image/video or voice for it, and no take may reference it (`generation[].references[]`) — never invent an id to fill the field. Otherwise stage 2 resolves appearance, presenter image/video and voice description/sample from it; no path, URL or version goes in the plan. | `character[].avatarId` |
| `id` | R | The id of the component this request produces. | `generation[].id` |
| `duration` | R | The **planned request span** the take covers, in whole seconds as a string: a positive integer. Not one model request's length, and not a final timing promise: stage 1 writes the content span (script estimate, action or reference); when it exceeds the chosen model's maximum, the renderer splits it into `ceil(duration / that maximum)` takes, each within the same range, laid end to end. The take need not equal the passage: the renderer cuts a longer take at the window and lets a shorter one end into the backdrop (no implicit hold). A take with no `during`/`trigger` fills its declaring segment; if shorter, the tail shows the backdrop. A `during` window is how a take covers only part of its segment. Those are rendering rules, not permission to plan required speech outside its window: for generated speaking takes, stage 1 sizes the passage and its windows for the complete performance ([timing](script-and-time.md#measure-before-choosing-durations)). A **visible speaking take** is measured and fitted by the renderer; required words are never cut. The plan's passage and window times remain targets. For actual timing, the local agent records only the returned unit's measured duration; a reused unit is measured the same way. When a passage is short, say in `desc` that the action completes by its end, so the cut at the window does not remove the payoff; never abbreviate required spoken wording this way. | `generation[].duration` |
| `generateAudio` | o | Whether this request also generates audio. A silent visible presenter sets it `false`. Stage 1 writes the intent. A supplied voice performance that carries the passage's words owns the words and timing; no separate speech is generated for it ([supplied media](supplied-media.md)). Stage 2 checks the actual returned take, not only whether the model's Surface declares audio: a model may return usable sound without that declaration. A visible take that actually says a spoken turn owns that turn's sound and uses its native audio; no separate speech voice is generated for the same words. Where the model returns no usable native audio, record the gap; a separate voice belongs to voiceover, not an unsynchronized replacement under visible lips. A passage whose wording an avatar-backed role speaks needs a voice: with a take, one take needs audio on; with no take it is narrated from that avatar. A roleless turn is narration by default; when a visible take with `generateAudio: true` actually says it, that take carries the words; otherwise the execution config's speech model speaks them, and the plan writes no voice or voice id. A `sound` component used only for a music bed or effect is not a voice path. When one passage has several generated takes with `generateAudio: true`, each needs a distinct audio role; if not, choose one audio owner and set the others to `false`. | `generation[].generateAudio` |
| `references[]` | o | Model inputs; each item is `{material}` or `{character}`, exactly one; optional, `[]` legal. Only a `character` reference needs a non-empty `avatarId`; a `material` clip carries its own performer without one. A take needing a performer neither an avatar nor a clip carries records the gap; it stops only if the shot cannot be produced without that performer. Items of one kind reach the model in written order. | `generation[].references[]` |
| `references[].material` | o | The material the model reads: the same `{kind, id}` shape as `components[].material`, with `kind` `image` (a product or non-avatar picture) or `clip` (whose performer, camera move, action or effect the take borrows) — a sound is not a model input. It is prepared as [supplied media](supplied-media.md) requires; stage 2 uploads it at ≤720p. How many the model accepts is decided at build: stage 2 trims to the chosen model's port and records it; their excerpts normally total at most 15 seconds — the plan envelope — and a longer total is legal, trimmed at build. A `clip` needs a chosen model that accepts video input; otherwise stage 2 drops the reference and records. | `generation[].references[].material` |
| `references[].character` | o | Exact `character[].name`; casts that role on camera or as its voice, so `avatarId` must be non-empty — stage 2 resolves it to the presenter's image/video or voice. An avatarless role cannot be referenced. Exclusive with `material`. | `generation[].references[].character` |
| `references[].sourceTime` | conditional | Required when `material.kind` is `clip`, forbidden when it is `image`: `{start, end}` in seconds, `end > start`; 2–15s is the plan envelope — stay inside it, exceed it only when the content cannot be represented otherwise (stage 2 adapts and records the exception). An excerpt, not playback: `speed` and `loop` are errors. | `generation[].references[].sourceTime` |
| `id` | R | Window id matching `[a-z][a-z0-9_-]{0,63}`; unique within the plan. | `windows[].id` |
| `from` | R | Window start `{ segment, start }`. | `windows[].from` |
| `from.segment` | R | Segment id that anchors the start. | `windows[].from.segment` |
| `from.start` | R | Start as `{frames, seconds}`, counted from that segment's start; never negative, never past the segment. On a segment boundary use the next segment's `start: 0`. | `windows[].from.start` |
| `to` | R | Window end `{ segment, start }`. | `windows[].to` |
| `to.segment` | R | Segment id that anchors the end. | `windows[].to.segment` |
| `to.start` | R | End as `{frames, seconds}`, counted from that segment's start; may equal the segment end. On a boundary use the previous segment's end; at the film end use the last segment's end. The window is `[from, to)`; `from` must precede `to`. | `windows[].to.start` |

At a boundary, `to.start` names the previous segment's end and `from.start` the next segment's `0`;
a `to` using the next segment's `0` is a boundary error.

**Why 0.5s for a picture-shot window.** Below roughly half a second an unfamiliar image reads as a
flash, not a shot. The 0.5s minimum is a plan product rule, not a compiler limit: the compiler only
requires a non-empty exact-frame interval (0.1s is invalid; at 30fps it would be 3 frames).
Sound-only windows may be shorter; typography/overlay windows are not shots. A `trigger` window's
length is estimated in stage 1, so the validator warns instead of checking it.

`start` and `duration` in `segments[]`, and `start` in `windows[]`, share the `{frames, seconds}`
shape.

One avatar may serve several characters; one character has exactly one avatar. Multiple avatars
cannot be merged into a character — a multi-view identity belongs to the avatar entity, while two
people in one shot are two characters. `character[].name` is a role key, not a display name: keep it
exact (case and whitespace) and update every `turns[].role` and `references[].character` when it
changes.

A task with no presenter avatar has no avatar-backed character: the role neither appears nor speaks,
and no take may reference it. With no other voice path, do not write fiction into `turns[]`: keep
the passage wordless or use the actual sound it carries. Product, graphic and non-character
action/environment shots can take the passage without that role. A retained reference clip keeps its
performer: where the brief keeps that performance, name the excerpt as a `kind: "clip"` model input
([reference video](reference-video.md#when-the-reference-itself-is-material)); do not invent a
character to keep its on-camera shape.

`generation[]` carries only the take's `id`, `duration`, `generateAudio` and `references`. Provider
and output resolution come from the task's execution environment; stage 2 derives `kind` from the references. No
filter, generation aspect or generation resolution field exists.

## Frame rate

The plan writes one of these integers. Choose the delivery rate with
[the timing rules](script-and-time.md#choose-the-project-frame-rate).

| field | values |
| --- | --- |
| `frameRate` | `24` · `25` · `30` · `50` · `60` |

## Desc content

A delivery pace derived from the passage's wording and duration is an execution constraint, not a
second content direction. For a generated take or still, `desc` names the framing and composition,
lens and focus, camera move, light and look or grade, and the action or performance shown. When a
picture takes the place of a measured reference shot, state how the target differs from that shot;
the inherited framing, camera, light and performance need not be described again. When the
take changes picture within itself, say the shots in order (shot 1, shot 2, …) and what changes at
each cut; keep one camera move per shot. Keep added readable text out of the picture — no labels,
logos, watermarks or interface text — while text belonging to a referenced physical surface stays
attached. When the request carries several references, say what each supplies (the person reference,
the product picture, the video reference's camera move). A take's references are
`generation[].references[]`; a generated still's are the ordered component ids in
`placeholder.references[]` (input order). **Name only the references the plan carries**: a character
with an empty `avatarId` is no person reference. A product reference needs a product image the plan
carries: the task's supplied product picture, used first; a clean frame of the reference's product
may serve only when none is supplied or the work needs a look that picture does not show, provided
the brief keeps that product. Otherwise the description asks for a picture none of its inputs shows;
such a frame supplies its visible look, not a product claim. A video excerpt is not motion-only
either: its performer, wardrobe and world arrive with its motion. A plan that changes the person
must carry the identity source — `references[].character` for a presenter (not a raw image), or a
supplied picture in `references[].material` — and say what each supplies; a person who exists only
in `desc` is a new casting, not the excerpt's performer, and cannot promise the same person across
takes (`reference-video.md`). Two to five sentences is the useful length; add one only when the
direction needs it.

The same continuity applies to a scene, object or state: when it exists only in `desc`, every take
invents it again, so carry a shared reference or accept the difference explicitly. An image
reference's whole frame — set, props, clutter — is an input, so `desc` cannot subtract it: align
with the image or choose a clean reference.

A slot an authored component draws — a `placeholder` with a `device` whose `reason` is not
`needs_performance` — carries its visible copy through `desc` too: quote every string the viewer
reads as its own 「…」, one string per quotation (the marks are a marker, not typography), because
stage 2 draws the device from this text and adds no uncarried text. Inside such a description the
corner brackets mark copy or a quoted icon glyph, never emphasis, so a check can read them. A placed
picture (a component with `material`) or a `styleId` instance has no generation direction: `desc` is
not a note field and stage 2 draws no text from it.

## Motion

A slot that shows a real picture may carry `motion` — how it moves or fades inside its window; a
value, not an effect name, that stage 2 lowers to the Clip's Motion keyframes.

| field | values |
| --- | --- |
| `motion.anchor` | `window` · `start` · `end` |
| `motion.from` / `motion.to` | `x`/`y` as `"N%"` of the canvas (default `0%`), `scale` > 0 and uniform (default `1`), `opacity` 0–1 (default `1`). These four keys are the whole state; any other key is an error (no rotation) |
| `motion.duration` | `{frames, seconds}`, positive; required with `start`/`end`, absent with `window`; **shorter** than every window of the slot |

- `from` is the state the picture starts in; omit it for the identity state. `to` is required and
  must differ from `from`.
- The change is **linear** (no easing field; stage 2 writes keyframes without one). The transform is
  a translate composed with a uniform scale about the **centre of the frame**, so `x`/`y` move it
  without scaling and `scale` grows it from the middle.
- `anchor: "window"` runs the change across the whole window. `"start"` reaches `to` after
  `duration` frames and holds; `"end"` holds `from` until the last `duration` frames. Both need
  `duration` shorter than the window: the hold after the ramp is a state of its own, so a ramp as
  long as the window has nowhere to hold.
- A slot with a non-empty `trigger` may carry only `anchor: "window"`; `trigger: []` is the passage
  default.
- Each window is an independent appearance; the motion runs again.
- A passage-boundary fade is two motions of the same length: outgoing `anchor: "end"` with `opacity`
  falling to `0`, incoming `anchor: "start"` with `opacity` rising from `0`. A dissolve also needs
  both pictures on screen at the join: stage 2 authors a handoff Clip for that, and the plan's
  windows stay as they are. A performance take carries no motion of its own, so the neighbouring
  side's ramp is what can reach it; a split-screen device has no single picture, so its boundary
  stays a cut.
- A still stage 2 generates may carry motion: by render time it holds a real picture. A
  **performance take** may not: its camera is the one `desc` asked for, and a second motion would
  move a shot nobody authored.
- A multi-panel `frames[]` slot is a split-screen device; animate its panels in stage 2.

## Source time

`sourceTime` is `{ "start": 0, "end": 3.2, "speed": 1, "loop": false }`.

- `start` and `end` are seconds into the material; `end` is greater than `start`.
- `speed` is source seconds per target second: `0.5` is half speed, `2` is double.
- `loop` makes the window length a choice: longer replays the range, shorter truncates it.
- A `clip` material needs exactly one `during` window. Without `loop` that window lasts
  `(end − start) / speed` seconds (within one frame); with `loop: true` it may be longer or shorter.
- `end` past the material is an error stage 2 stops on, not a stretch or clamp; the 2–15 s envelope
  is a separate warning, so a long excerpt inside the file is adapted, not stopped.
- Speed and loop are for picture only: a sound material's trim takes `start`/`end` alone, and a
  generated take is never retimed. Stage 2 may source-trim a generated take without `rate` when
  removing a non-speech head or tail to fit its passage, with the source interval the same length
  as the Window; the audio and picture stay on that same source interval.

## `typography[]`: a look plus geometry

A typography entry states its look in `style` and its geometry and timing at top level; stage 2
draws it directly. `style` is a closed value object: `font` from the font whitelist, `weight` inside
that family's range, `italic` only when the family ships a real italic face, `fontSize` a positive
percentage of canvas width (so one value keeps the same share at 720p and 4K; the plan's `size` is
the wrap box, not the type size), `color` `#RRGGBB`/`#RRGGBBAA` (alpha independent of the whole-card
`opacity` in 0–1), `letterSpacing` and `lineHeight` em multiples of the type size, and `stroke`,
`shadow` and `box` small closed objects whose em lengths multiply the type size. `plan.example.json`
shows `letterSpacing`, `lineHeight`, `stroke`, `shadow` and `box` on its cards. Copy these exact key
names; other spellings (including CSS-style names) are not plan fields. The plate is one band per
wrapped line, not one block around the whole card.

| card field | values |
| --- | --- |
| `align` | `start` · `center` · `end` |
| `overflow` | `visible` · `clip` · `ellipsis` |
| `layout` | `point` · `area` |
| `style.font` | the font whitelist families |
| `style.weight` | an integer inside that family's range |

`pos` is the top-left corner of the placement rectangle in both — the line start for `point`, the
box's top-left for `area` — with LTR start. Cards have no capacity warning, so line breaking has to
be checked on a rendered frame.

A card that must read as **centred** is an `area` card: give it a `size` wide enough for the line
and `align: "center"`; the box's `pos` stays top-left. A `point` card has no "centred" field, so its
`pos.x` must be derived from the line's width — the usual way a wordmark runs past the right edge.

A typography entry's own `trigger`/`during` is one occurrence; a component whose `styleId` points at
it is another at that component's window and place. Two occurrences with the same window and place
draw the same words twice; the validator warns, and stage 2 still draws both because the plan is the
content authority. Give them different windows or places when one card is intended.

A card made of more than one styled block — a brand line over a body line, say — is **one typography
entry per block**: each states its own `style` at its own `pos`, and each becomes its own
`<typo:Flow>` or `<typo:Point>`.
Do not pack several lines into one `text`: one entry is one block, and line breaks inside a block
belong to its box. There is no card-group field: the blocks of one card relate only by their boxes,
`z` and windows.

A card cannot delegate its look: its style is written field by field, and stage 2 invents no style.
Omit a field only when the rules state its default; omitting a required style field is never
legal. A single look cannot hold a gradient on one accented word or a serif lead-in over a sans
body, so those are captured per entry instead.

## Font whitelist

These are the families a Source may declare in `<fonts:Face package=…>`; tiers group them by
purpose/coverage, not availability. Write the **family name**, not a package name: `package` is what
a Source declares. A one-weight family has no variable version: its static package serves it. A
multi-weight family must name the `-variable` package, whose `wght.css` covers the whole axis; a
multi-weight static package declares a variable axis and fails to resolve. The table is also data in `font-families.mjs`; keep the page and that module identical.

The film does not match a family name: it types by the bytes each `<media:Font>` names, so **the
server needs none of these families installed**.

A card's family is `typography[].style.font`, one of the families below; `weight` and `italic` are
read from the same row.

| family | tier | package | weights | italic | scripts |
| --- | --- | --- | --- | --- | --- |
| `Inter` | T0 | @fontsource-variable/inter | 100–900 | yes | Latin, Cyrillic, Greek, Vietnamese |
| `Noto Sans SC` | T0 | @fontsource-variable/noto-sans-sc | 100–900 | no | Simplified Chinese, Latin |
| `TikTok Sans` | T0 | @fontsource-variable/tiktok-sans | 300–900 | no | Latin, Cyrillic, Greek, Vietnamese |
| `Archivo Black` | T0 | @fontsource/archivo-black | 400 | no | Latin |
| `Montserrat` | T1 | @fontsource-variable/montserrat | 100–900 | yes | Latin, Cyrillic, Vietnamese |
| `Bebas Neue` | T1 | @fontsource/bebas-neue | 400 | no | Latin |
| `Noto Serif SC` | T1 | @fontsource-variable/noto-serif-sc | 200–900 | no | Simplified Chinese, Latin |
| `Noto Sans JP` | T2 | @fontsource-variable/noto-sans-jp | 100–900 | no | Japanese |
| `Noto Sans KR` | T2 | @fontsource-variable/noto-sans-kr | 100–900 | no | Korean |
| `Noto Sans TC` | T2 | @fontsource-variable/noto-sans-tc | 100–900 | no | Traditional Chinese |
| `Noto Sans Arabic` | T2 | @fontsource-variable/noto-sans-arabic | 100–900 | no | Arabic |
| `Noto Sans Thai` | T2 | @fontsource-variable/noto-sans-thai | 100–900 | no | Thai |
| `Noto Sans Devanagari` | T2 | @fontsource-variable/noto-sans-devanagari | 100–900 | no | Devanagari |
| `Noto Color Emoji` | T2 | @fontsource/noto-color-emoji | 400 | no | Emoji |

`italic: no` means no real italic face: italic is not synthesised; the renderer uses the next real
face or upright text. **Brand fonts are not in this list**, and the plan cannot name one: the
families here are the plan's only font choices.

`Noto Color Emoji` is a **fallback-only** family: it may be appended to a Source's stack, never used
as the primary family. It has only 400 normal; no italic. There is no plan `emoji` field; color/text
presentation comes from the Unicode sequence (for example `☎️`).

## Values this protocol owns

Its own vocabulary: `layout` (`point`/`area`; `path` is unsupported
— no path geometry), `motion.anchor` (`window`/`start`/`end`), and values left to the writer
(`placeholder.reason`, `placeholder.device`).

## Language

`meta.language` names the language **the wording in this plan** speaks. Write the wording first,
then take its code: a brief in English that asks for Chinese lines is `zh`, because the code drives
the alignment of the lines actually said. This deployment supports exactly these codes; `zh-Hant`
aligns as its language part `zh`, and every other code passes through.

When the task supplies a BCP-47 locale instead, take its code here: `zh-Hant` and `zh-TW` are
`zh-Hant`, `pt-BR` is `pt`, `en-US` is `en`. A locale with no code here is unavailable: stop and
report it, never fall back to another language. Chinese is the one language whose script changes the
answer, so it is the one with two codes.

| code | language | unit | slow | normal | fast | script |
| --- | --- | --- | --- | --- | --- | --- |
| `en` | English | syllable | 4.2 | 4.6 | 5.6 | `latin` |
| `zh` | Chinese | character | 4.2 | 5.25 | 6.5625 | `zh` |
| `zh-Hant` | Chinese (Traditional) | character | 4.2 | 5.25 | 6.5625 | `tc` |
| `ja` | Japanese | character | 6 | 7.5 | 9.375 | `ja` |
| `es` | Spanish | syllable | 4.72 | 5.9 | 7.375 | `latin` |
| `de` | German | syllable | 3.5 | 4.4 | 5.5 | `latin` |
| `fr` | French | syllable | 4.0 | 5.0 | 6.3 | `latin` |
| `pt` | Portuguese (Brazil) | syllable | 4.7 | 5.9 | 7.4 | `latin` |
| `ko` | Korean | syllable block | 4.1 | 5.1 | 6.4 | `ko` |
| `id` | Indonesian | syllable | 3.5 | 4.4 | 5.5 | `latin` |
| `vi` | Vietnamese | syllable | 3.0 | 3.8 | 4.8 | `latin` |
| `tr` | Turkish | syllable | 4.1 | 5.1 | 6.4 | `latin` |
| `uk` | Ukrainian | syllable | 3.8 | 4.7 | 5.9 | `latin` |

**Traditional Chinese** uses the separate `zh-Hant` code; its script needs `Noto Sans TC`, and it
shares `zh`'s unit and rates. The `script` column names the typography script family;
`scriptOfLanguage` in `languages.mjs` owns the mapping. That family is not part of this table: the
font whitelist above states which family covers which script, and any family whose coverage column
matches is legal.

**The unit and the rate size each passage.** Syllable languages are measured by syllables, Chinese
and Japanese by characters, Korean by Hangul syllable blocks (one per precomposed block), and
Turkish and Ukrainian by their vowels (one per syllable). Rates are authoring delivery densities in
units per second, not measured guarantees: `en`, `zh`, `ja` and `es` are the local estimator's own
rates; `de`, `fr`, `pt`, `ko`, `vi` and `tr` are placed from one cross-language study's ratios
against the `en` anchor; `id` and `uk` are separate studies (a conversational speaking rate and a
Ukrainian read-speech full tempo). Keep one delivery density across a piece rather than mixing rows
per passage.

**Turkish.** Use the authored casing: the plan has no `textTransform` field, and no renderer applies
a transform, so one would read the dotted and dotless i by default rules — `uppercase` turns
`istanbul` into `ISTANBUL` instead of `İSTANBUL`, `lowercase` turns `IŞIK` into `işik` instead of
`ışık`.

**Measuring.** `en`, `zh`, `ja` and `es`: `node references/creation/estimate.mjs --language <code>`.
`de`, `fr`, `pt`, `id` and `vi`: the estimator's English syllable counter with the language's own rate —
`--language en --rate <normal in this table>`; for `vi` every authored token is one syllable, as
that counter reports. Never pass `--language auto`: it decides from words the text contains, and a
French or Turkish passage is read as Spanish, changing the rate by about a quarter. Korean, Turkish
and Ukrainian have no usable counter in that mode — the English counter strips the Hangul blocks,
the Turkish vowels `ı ö ü`, and Cyrillic. Count their units with
`node references/creation/estimate-units.mjs --language ko|tr|uk --text "<the wording>"` and divide
by the rate in this table. The estimator reports its counter's own language (`en`), not the plan's: read its
units, not that label.

## Currency
