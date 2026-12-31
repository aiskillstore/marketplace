# Directing generated video

## Quick find

 ·
[Let footage carry temporal behavior that matters](#let-footage-carry-temporal-behavior-that-matters) ·
[Give each input its own responsibility](#give-each-input-its-own-responsibility) ·
[Direct the reason for an action](#direct-the-reason-for-an-action) ·
[Give restraint an expressive purpose](#give-restraint-an-expressive-purpose) ·
[Ground actions in the generated scene](#ground-actions-in-the-generated-scene) ·
[Choose the generation relationship](#choose-the-generation-relationship) ·
[Direct camera and cuts as part of the passage](#direct-camera-and-cuts-as-part-of-the-passage) ·
[Size the request around the delivery](#size-the-request-around-the-delivery)

Read this before writing or adapting a video prompt, performance direction or action. An image can
establish who and where; generated video brings the plan and visual idea to life through speech,
interaction, camera behavior or silent action.

Read this page for passage shape and the direction its `desc` needs.

For creator-led social video, favor an appealing, engaged performance: the speaker responds to what
they are saying and draws someone into the thought. Voice, expression and movement carry that
relationship together. Expressiveness concerns how clearly the attitude comes through; it can be
outgoing or restrained.

## Let footage carry temporal behavior that matters

Choose generation inputs from what the new shot must actually realize. A still can establish a
person, object, place or composition; prose can direct an action and its expressive purpose. When a
particular unfolding in time is essential to the result — its performed rhythm, path, contact,
coordination or camera relationship — and prose and stills would lose that information, the plan names
a short excerpt of that footage as a video reference (`generation[].references[]` with a `material`
of `kind: "clip"` and a `sourceTime`), and the service cuts that excerpt to the model's port and attaches it. This judgment
follows the action the work needs, whether or not the user names a generation method. A broadly
described action can leave
more freedom to the model when its exact movement is not the point.

Replacing a person is a common case; the target may instead change an object, world, words or sound.
A comic speaking performance can depend on the relation between vocal phrasing, face, gesture and
camera angle; dance on coordination, a fight on contact, and a fixed-camera mishap on how its cause
and payoff develop within the view. Watch and listen to learn what the source contributes. Its vocal
manner can inform direction, while the plan and [voice direction](voice-direction.md) establish the
target's words and voice. The video reference can carry temporal behavior while image references
establish the new visible facts and the prompt directs their relationship.
[Transformation](../../creation/transformations.md#reshape-an-event-from-footage) owns what the
new work keeps and reshapes. Watching a reference to understand a work is distinct from connecting
a selected excerpt as an actual generation input.

The plan's excerpt targets 2–15 seconds and at most 15 seconds of video references in total, with as
many per request as the plan carries, and the file is ≤720p. The service trims them to the ports: it cuts the excerpt to the
model's port, keeps it on a clock the service accepts (24–60 fps), and attaches the result; describing the footage in prose does not supply its temporal
behavior to the model. The plan states the excerpt and its source window; build applies the chosen
model's supported combinations and media requirements. Classify the material by what the excerpt
actually shows, not by the plan's intent. Inspect the selected excerpt, not just its first frame.

For a longer action, distinguish the duration of source footage the model can accept from the
duration it can produce in one request. Use one request when the model's capability and the work's
continuity allow it. A forty-second fight might contain several exchanges and reversals, or its
uninterrupted choreography might be the point. If separate requests serve the work, select excerpts
around meaningful action or camera relationships and carry forward the target
people, objects and world through useful references. The plan cannot declare a literal boundary
frame, so carry continuity through references and direction. The accepted outputs establish the
target's actual time. When uninterrupted continuity is essential, use a capability that can carry
it or explain what an edited interpretation changes. When an accepted wordless action carries the
passage, empty Segments
let that material establish its time without word tokens.

[Reference relationships](generated-dependencies.md) owns how images carry identity and world
forward across requests. This page owns the decision to give a video request temporal evidence.

## Give each input its own responsibility

| Input | Responsibility |
| --- | --- |
| Character-and-scene references | appearance, setting, framing and the physical state to preserve |
| Product, interface or other factual references | the visible facts that need continuity or exactness |
| A video reference the plan names | performed, physical or camera relationships whose timing should guide the new shot; the service trims its excerpt and attaches it |
| Recurring voice references | a speaker's intended voice identity when the model accepts them |
| Plan dialogue | the exact words and speaking turns for a visible performance |
| Reusable prompt pattern | a reusable prompt relationship that fits this kind of work |
| Passage direction | attitude, vocal delivery, attention, physical interaction, camera behavior and motivated cuts |

State those responsibilities in the plan. Prompt prose does not create a media edge, and a
reference does not explain which fact it should preserve.

A video reference's pixels carry its performer, wardrobe, framing and any interface with its motion; a
direction that asks for a different person or world competes with them rather than removing them. When
the excerpt is gameplay, lead with the intended clean frame and its uninterrupted edges, then name the
interface to exclude — a trailing list of negatives is weaker than saying what fills the frame. When
the plan's framing differs from the excerpt's, state the target framing (full body, continuous action,
centred) instead of repeating the excerpt's crop.

For a visible A-roll performance, the generated video normally carries the person's picture, exact
spoken delivery and sound together. Give the request the useful camera image, the recurring Voice
Reference when supported, and the Segment's dialogue.
[Voice direction](voice-direction.md) owns the casting and sample that establish who the person sounds
like. The passage's direction gives that voice its current attitude and delivery.
The plan's [wording](../../creation/script-and-time.md#write-the-words-that-will-be-spoken) is what
the renderer speaks; the renderer resolves the intended pronunciation, including names, abbreviations
and numbers. The plan has no separate pronunciation field; do not rewrite the wording into a
phonetic spelling to force a reading.
Independent speech is a different A-roll construction, described in
[Voice and performance](voice-and-performance.md).

For silent B-roll, direct the visual event and omit speaking identity that the shot does not use. A
listener or reaction shot can remain silent while still breathing, noticing, adjusting posture or
responding through expression. [B-roll](b-roll.md) owns its editorial relationship to the underlying
performance.

## Direct the reason for an action

Give the passage a clear expressive intention, then specify the few details that decide how it
lands. Start with how the speaker regards the subject and relates to the listener: eagerly sharing
a discovery with a friend, weighing an ambitious claim with skeptical interest, or affectionately
roasting something they know well. Such directions suggest voice, expression, posture and rhythm
together. Their value is the performable relationship they contain.

As with [Image direction](image-direction.md#two-ideas-behind-every-sentence), high-level
language should carry sensory direction. The model can realize "admiring but incredulous" across a
whole passage. Words such as "lively" or "expressive" set an energy level; the speaker's particular
response to the meaning gives that energy direction. Locate the consequential thought in the plan
and make its expression concrete: what earns an accent, changes the face, or moves the body?
Voice, expression and gesture can reinforce one response, with whichever channels make it legible.
A single revealing reaction can carry the thought; specifying all channels at every phrase adds no
inherent value.

For example, alongside a plan that questions a price and ends with an ironic compliment:

```text
She is venting to a friend with affectionate exasperation at how overpriced this is. At the price,
her eyebrows rise and her open palm turns upward with an incredulous vocal accent. Let the final
compliment land with a teasing smile in her voice.
```

The first sentence directs the entire encounter. The details make the price and the ironic turn
read clearly; the remaining phrasing and movement can grow naturally from that attitude. A detail
earns its place when it clarifies a judgment, reveals a response or preserves an important physical
relationship. Attaching a hand movement to every phrase adds choreography without necessarily
strengthening the expression.

Let the thought determine whether the attitude develops or holds: an example may win a skeptical
speaker over, while a firm argument may sustain the same conviction throughout. When adapting a
reference, recover what prompts the reaction and how it lands, then find the corresponding thought
in the new plan. This preserves the expressive relationship while letting the new words call for
their own movements and phrasing. Phrase-level emphasis should fit the performed language's tones
and cadence; a source-language stress pattern is not a universal performance instruction.

Carry the character, voice and useful physical relationships across Takes while directing the
attitude each passage calls for. The same speaker can invite, question, tease and persuade as the
argument develops. Shared direction can preserve their manner; the passage supplies the particular
response. Carry forward production continuity, and reconsider the expressive intention whenever the
thought changes. Stable framing leaves room for changes in face, voice and posture.

## Give restraint an expressive purpose

Seriousness can mean weighing a claim, insisting on a fact or challenging an assumption. A relaxed
person can tease, dismiss or show interest with very little effort. Choose the behavior that conveys
that attitude. A small, deliberate response can carry more conviction than constant movement.

For a serious judgment:

```text
She weighs the claim with skeptical interest. Her brow tightens at the price; she gives the number
a pointed emphasis, then lands her judgment with a small, decisive nod.
```

For a languid response:

```text
He lounges back in the chair, amused that anyone finds this impressive. He draws out the setup
with a sideways glance, then tosses off the verdict in a light, dismissive tone.
```

These are different intentions, not prescribed poses for every serious or relaxed person. Breathing,
blinking and small posture adjustments supply ordinary life; the speaker's response to the content
supplies the performance. Direct that response even when the body stays almost still.

Contrast describes a relationship between things; it leaves the performer's attitude unspecified.
Turn the chosen relationship into something the person can express: "She tries to sound composed,
but cannot quite hide her pride in the result" gives voice and expression a shared direction.
Humor reaches the viewer through the words, situation, response or delivery. A straight-faced
performance can sharpen a clear joke through pointed emphasis or a dry turn of phrase; an unusual
appearance alone does not make an even explanation funny. [Treatment](../../creation/brief.md#treatment-is-the-directors-answer)
owns how the premise becomes a viewer experience; action directs the person's part in creating it.

## Ground actions in the generated scene

The prompt describes what this generation should make visible over time. Give a performer physical
relationships with the camera, people, props and parts of the setting that actually exist in the
generated scene. Translate a later graphic's framing needs into the camera view, gaze or gesture
the video should perform. Give the later typography, icon or product card its own content and events
through composition. A prop or display intended to exist within the generated scene can be described
as that actual object and connected through the relevant references.

The spoken subject and the visible action have separate responsibilities. A speaker can discuss
objects, quantities, transformations or an imaginary demonstration while the camera records only
their performance in the referenced setting. Preserve the words in Dialogue; use action to describe
the person's response to those words. A quoted phrase can locate a vocal accent or a hand beat
without asking for its meaning to appear as an object, written label or event in the shot.

Make the performer the subject of the direction. "She gives the promise a satisfied accent and a
small nod" identifies what the camera and microphone should capture. "Make the idea tangible" or
"show that it works" leaves the means of demonstration open. Complete that translation into the
intended voice, expression or physical interaction before writing the request. Read the assembled
prompt as one account of the generated scene; a general no-text instruction does not resolve an
ambiguous invitation to demonstrate the spoken content visually.

Capable video models can turn figurative wording into literal objects, events or transformations. Use
concrete visible language for intended gaze, gesture, movement, camera behavior and cuts when a
metaphor would introduce the wrong scene content. Social attitude and aesthetic shorthand remain
useful when they direct performance; an imagined object or event belongs in the prompt when it should
truly appear in the generated world.

Give the performer an attitude they can express, such as questioning a claim with skeptical interest.
The broader purpose of persuading an audience belongs in Treatment; translate it into this person's
delivery and interaction. Decide whether a described action really happens or whether a gesture is
intended, then state that choice. The plan's directions connect those performance choices to the whole composition.

Natural emphatic gestures are usually more reliable than asking fingers to display an exact number.
Let speech, typography or MG convey the quantity while pointing and hand actions serve the performance.
An encounter also has edges: someone interrupted can first be occupied, and someone finishing can
begin to leave. Small causes make a clip feel like a piece of life rather than a pose bounded by the
encoder.

## Choose the generation relationship

Choose the relationship below for the intended shot. The chosen model's resolutions, references and
request lengths belong to build; the plan states the intended shot, not the model's ports.

A plan can express two generation relationships:

| Relationship | When it fits |
| --- | --- |
| Text-directed video | The intended world and action do not depend on an existing visual identity, composition or motion reference. |
| Reference-directed video | Images, or a video excerpt the plan names, should guide identity, world, motion or camera language without declaring literal endpoints. |

Reference-directed generation is the strong starting point for controlled Didoo production because
useful images can already establish people, scenes, products, composition and visual continuity. The
requested performance then makes that world move. Text-directed generation remains useful when its
relationship is genuinely the one the shot needs. Frame-conditioned video would need a first- or
last-frame field the plan does not have; never plan or write `FrameVideo`
(Models).

Model-specific surfaces and prompt kits are implementations of these relationships, not the craft
itself. The plan states the relationship through its direction, references and passage design; it
names no package, slot or recipe. The service chooses the implementation.

Composition, camera, edit rhythm, performance and gesture choices shape different aspects of the
footage. Choose them to support the intended delivery, and write the passage's particular meaning and
reactions into its direction.

## Direct camera and cuts as part of the passage

For ordinary direct-to-camera social video, prefer pause-trim jump cuts at phrase boundaries. This
edited rhythm keeps the explanation moving and gives the footage the immediacy of a creator's own
cut-down recording. Stable framing, expressive acting and frequent edits are compatible choices.
Express that rhythm in the passage direction.

A podcast can cut with a speaker or toward a meaningful reaction. A street interview can favor the
guest and use the interviewer view for a reaction. An unfolding action or a held reaction may gain
its effect from a continuous shot; choose that temporal shape when it serves the passage.

One generated video can contain multiple shots, several speaking turns or a split-screen composition.
One Segment is not one speaker turn or one camera shot. Conversely, several Takes can reuse the same
character-and-scene image and meet at natural editorial cuts. A genuinely continuous shot calls for
the model relationship and direction that preserve that action. See
[Reference relationships](generated-dependencies.md) when deciding which visual or motion evidence
should condition each request.

When a reference's seam could be one camera or two panels, read it before choosing a device: shared
perspective and vanishing points, and objects crossing the seam continuously, mean one camera;
separate perspective, scale or light with no object crossing mean two panels. Record the decision;
a one-camera composition is not a split device.

When the chosen model supports it, several camera images can guide one request through different
views or locations. Direct which people, settings and states each image contributes and how the
passage develops among them. Reference images in this relationship guide the generated footage;
the plan cannot declare a literal endpoint frame.
Choose the request's span from the intended performance and the model's supported duration and
reference inputs, not from a one-image-per-shot correspondence.

A prompt-directed jump cut asks the generator for an edited rhythm; it does not inspect or trim the
returned media. When produced footage needs a deterministic cut, speed change or trim, use the
corresponding media operation and align the edited result before the passage uses it.

A cut the reference makes *inside* a shot is improvised when the direction asks for it: one request
returns one clip, so "the grid holds for a third of a second, then hard-cuts to full frame" asks it to
improvise an edit rather than perform one. Where the two sides must land where the reference
puts them — a cover that holds a fixed beat, then a full frame — that is a deterministic cut: give
each picture its own shot window and let one request direct one continuous action, or place the cut
with the media operation.

## Size the request around the delivery

Use the local speech estimator on a spoken Segment at its intended pace, including time for meaningful
interaction, pauses and actions. [Wording and time](../../creation/script-and-time.md#measure-before-choosing-durations)
owns the command, rounding and the relationship between estimated duration and real aligned time.
Choose that pace from the intended performance and carry it into the voice and passage direction.
When a passage is already sized for its intended pace and the timing is still tight, put the pacing
and finish-by constraint in the leading direction block, before the dialogue; state a finish-by time
inside the passage with a margin and that the remaining time stays silent. A late or vague "brisk"
line is not enough.

The direction shapes the performance; it does not enlarge the plan's passage target. When the
complete required wording cannot fit there at the intended pace, you must revise the timing or the
wording it is free to change, not ask the service to repair an undersized passage with a prompt.
The renderer measures the actual performance: when times are targets, a complete performance that
needs more time is owned by the renderer, not cut or retried locally. The local reuse record keeps
only the returned unit's measured duration. When the task fixes the wording and the time, record the
unresolved shortfall.

For brisk social delivery with trim cuts, `fast` is a useful starting choice; the name `normal`
does not make it the right rhythm for every piece. A shorter duration gives the words less room,
while the direction still supplies the stresses, attitude and reactions that make them engaging.
Measurement sizes the words; emphasis, attitude and motivated reactions give their delivery character.
The target's delivery determines how much generated media the passage needs; the reference video's
seconds help explain its rhythm without becoming the target duration automatically.

The service fits the chosen model's request lengths; write the content's span and let it tile when the
span exceeds that range. Those lengths constrain one generation request without defining the finished
work's Segment structure or edited beats. When the estimate does not fit one request
cleanly, reconsider the performable passage: a brief question and answer may belong together, a short
line may gain a meaningful reaction, and a long exchange may divide where its thought turns. Preserve
the intended meaning and energy, then choose a supported duration.

After production, normalized media supplies the real envelope and alignment supplies word positions.
Use that material and timing to judge how typography, MG, B-roll and other layers work with the
produced performance.
