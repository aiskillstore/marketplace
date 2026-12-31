# Brief and Treatment

## Quick find

[Brief preserves user authority](#brief-preserves-user-authority) ·
[Brand Kit](#brand-kit) ·
[Treatment is the director's answer](#treatment-is-the-directors-answer) ·
[Keep one formal Script](#keep-one-formal-script) ·
[Give each document one job](#give-each-document-one-job) ·
[Revise the owner of the changed fact](#revise-the-owner-of-the-changed-fact)

Read this whenever a target video is being defined, whether it begins from a reference, a loose idea,
or a requested revision.

## Brief preserves user authority

`BRIEF.md` records what the user wants and what only the user can authoritatively supply. It can be as
short as one sentence when that sentence is sufficient:

> Faithfully recreate this reference, but replace the presenter with the cat in `assets/miso.jpg` and
> the product with Didoo AI.

Add only facts that matter to the work, such as:

- the intended outcome, audience, platform, deliverable, or business purpose;
- the claim, product truth, offer, CTA, language, and facts that must remain accurate;
- references and what the user wants inherited from each;
- requested replacements, additions, removals, or style changes;
- private identity assets and exact brand material;
- hard duration, format, or delivery constraints;
- choices the user explicitly reserves for themselves.

Quote or closely preserve the user's wording where reinterpretation could change the request. Do not
expand an example video's Hook into a format rule or mix implementation choices into the Brief.

In a faithful adaptation of a reference, unmentioned relationships normally inherit from it: structure,
the role of each layer, the promise/payoff relationship, and the visual or audio systems that make the
piece work. This is a starting interpretation, not pixel copying. Where the available facts leave
materially different goals, private facts, meaningful value choices or deliverables unresolved,
choose the reading best supported by the supplied material and record the assumption you made.
Routine casting, art direction, shot choice, typography treatment,
component design, prompts, and implementation belong to the Agent.

Record the constraints the user attached to the work here, and keep them current when the user
changes them, so another conversation continues under the same understanding.
Record the environment or setup constraints the user attached to the work in the same ordinary
language. Brief preserves what the user asked for.

## Brand Kit

When the user asks to see or use their Brand Kit, read it through the task's `didoo_brandkit_get` tool as planning
evidence. It can supply the business name, description, audience, USP, tagline, logo, colours, fonts,
visual style, tone, story, founder notes, objection handling, comparison and exclusion guidance, and
compliance statements. The fields are optional suggestions, not a schema: use what the user has
filled, and do not invent what is absent. The service accepts arbitrary string keys and string values,
without validating key meanings.

The Brand Kit does not override the request, a supplied reference or the user's exact words. Apply it
only on the user's direction, not merely because it was read; when its relevance is uncertain, show the
user what would change and ask. It is not a render input: the service does not read it while rendering,
so any decision it supports must reach the plan.

Saving is a separate explicit update. Read the current map and preserve entries the user did not ask to
change; `didoo_brandkit_save` replaces the whole map. Do not write to the Brand Kit merely because the
work could use it.

## Treatment is the director's answer

`TREATMENT.md` turns the Brief, relevant reference understanding, and current creative judgment into
one complete creative design for the new work. It can cover:

- the creative premise and viewer experience;
- story movement, Hook, reveal, payoff, and CTA;
- target pacing and the jobs of major passages;
- character, performance, camera, locations, and visual world;
- A-roll, B-roll, Typography, MG, Effect, and Audio systems that the target actually needs;
- how requested transformations propagate through those systems;
- which generated or supplied media will act as identity and continuity anchors;
- open creative questions that genuinely prevent the design from becoming specific.

Write in director language. The Treatment may say that a ranking portrait accumulates into a board or
that a second podcast angle reverses the eye line while preserving the shared counter and light. It
does not need package names or element attributes.

Describe how the intended appeal reaches the viewer. If contrast carries the premise, say what
expectation the piece sets up and how its words, situation, reveal or response play with it. The
difference can suggest an idea; the piece still needs to express what makes that idea compelling.
Give the performer a clear attitude toward the subject and listener. Let
[voice direction](../playbooks/craft/voice-direction.md) and
[video direction](../playbooks/craft/video-direction.md) carry the choice into casting and performance.

Analysis (`ANALYSIS.md`) says why the old piece works; Treatment says what the new piece will be. Original
work reaches Treatment from the Brief, relevant examples, and the Agent's judgment rather than from
one dominant reference. These are different sources of creative evidence.

## Keep one formal Script

In stage 1 the plan is the authority for the spoken wording. Brief can preserve mandatory claims or
exact user-supplied phrases; Treatment can describe what each passage must accomplish. The plan's
`turns[].text` owns the actual words, roles and anchors.

## Give each document one job

These are working memory, not deliverables; Stage 1's only content deliverable is `plan.json`, and the material bytes beside it are `materials/`.
Write any of them only when a later step in this same session or a continuation will read it: a fixed
five-document set is not required, and an unread note is just cost. `transcript.json` and `evidence/`
stay as evidence the gates read. `BRIEF.md` and `TREATMENT.md` are the two sections above; these are
the rest.

- `ANALYSIS.md` is the current whole-piece understanding of a reference, or — when the work has no
  reference — of the user's material and request: form, story, recurring systems, relationships,
  function, and why the work holds together.
- `TIMELINE.md` connects what happens when with what it does for the viewer. For a reference, preserve
  the content, placement, entry, changes, persistence and exit of its visual systems, their word or
  action relationships, source times and useful evidence paths; without one, the same account covers
  the user's material and the target's intended pacing. Concurrent picture, speech, Typography,
  MG, Effect and Audio behavior belong to the same connected account.
- `transcript.json` is word-level speech evidence. It is evidence, not the director's interpretation.
- `evidence/` holds evidence worth reopening: observation media, measurement records, gate inputs and
  failed-attempt records. It is working evidence, not a deliverable; use ordinary human-readable names.
- `PROGRESS.md` is a short photograph of the work now: the live question, what remains to examine or
  make, next useful action, and real blockers. Established conclusions belong in their owning
  document instead.

Rewrite these files when the current truth changes. They are not logs. Write a discovery into the
document that owns it, keep its evidence once, and link to it rather than repeating it. Environment
state is not a fact of this work: which tools the task provides are read on each run, and only the
blocker a missing one causes is written down.

## Revise the owner of the changed fact

- A changed user goal, claim, constraint, or requested substitution changes the Brief.
- A changed story, shot logic, visual system, performance, or creative approach changes the Treatment.
- New evidence — about the reference, or about the user's material and request — changes its Analysis
  or Timeline; it may then cause the director to reconsider Treatment.

Brief changes only when the user's truth changes.
