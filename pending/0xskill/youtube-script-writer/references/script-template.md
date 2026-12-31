# Script template and markup

The delivered `script.md` uses this exact markup so that `scripts/estimate-runtime.mjs` can time it and an editor can shoot and cut from it without asking questions.

## Markup

| Markup | Meaning | Timed? |
| --- | --- | --- |
| `## 1. Hook (0:00-0:28)` | A section. Number it; the time range is filled in from the estimator. | Title not spoken |
| Plain paragraph | Narration, exactly as it will be said. One idea per paragraph. | Yes, at the wpm rate |
| `[B-ROLL: ...]` | Footage over the narration that follows | No |
| `[A-ROLL]` | Back to the presenter on camera | No |
| `[ON-SCREEN: "..."]` | Text that appears on screen, quoted exactly; 2-6 words | No |
| `[SFX: ...]` / `[MUSIC: ...]` | Sound cue (describe the mood, never name a copyrighted track) | No |
| `[DEMO +20s: ...]` | Action with no narration; `+20s` adds 20 seconds to the runtime | Adds the seconds |
| `[BEAT: re-hook - ...]` | A retention beat: re-hook, pattern interrupt, payoff, open loop. Say which. | No (resets the pacing counter) |
| `[CUT]` | Hard cut / jump cut point | No |
| `> Note: ...` | A note to the creator (why this choice, what to verify) | No |
| `# Production notes` | A level-1 heading after the last section ends the script; alternative hooks, runtime table, shot list and verify list go under it as `###` headings | Nothing after it is timed |
| `[YOUR STORY +15s: ...]` | A slot the creator fills in their own words (an anecdote or result you were not given) | Adds the seconds |

Inline brackets work too: `This is the part most people skip [ON-SCREEN: "THE SKIP"] and it costs them.`

## Skeleton

```markdown
# [Working title]

> Format: [tutorial / list / story / review / explainer] · Target length: [mm:ss] · Viewer: [who]
> Promise (what the title + thumbnail sell): [one sentence]
> Packaging: Title "[title]" · Thumbnail "[text on thumbnail / image]"

## 1. Hook (0:00-0:XX)

[COLD OPEN: the most striking 3-5 seconds of the video, shown first]
[Opening line: the stakes, the result, or the question the viewer already has.]
[ON-SCREEN: "..."]
[The promise in one sentence: what they will have/know by the end.]
[Credibility in one line, only if it earns trust.]
[BEAT: open loop - name something that pays off later]

## 2. [First section name]

...

[BEAT: re-hook - ...]

## N-1. [Payoff section]

## N. Close + CTA (X:XX-X:XX)

[Deliver the final payoff first; never end on "that's it".]
[One CTA tied to what they just got.]
[Bridge to ONE next video; this is where the end screen goes (last 5-20 seconds).]
```

## Rules of thumb for narration

- Write for the ear: sentences of 5-20 words, contractions, "you", concrete nouns, numbers said the way people say them ("about two thousand", not "1,987").
- One idea per paragraph; a paragraph is roughly one shot.
- Put the payoff word at the end of the sentence ("The setting that fixed it was six.").
- Every 60-90 seconds, give the viewer a reason to stay: a re-hook, a pattern interrupt (new location, graphic, demo, question to camera) or a payoff of an earlier open loop. Mark it with `[BEAT: ...]`.
- Cut throat-clearing: "In this video I'm going to...", "Before we start...", "So, yeah...", "Hey guys, welcome back" before the hook.
- Never invent facts, statistics or quotes. If the user did not give a number, write `[VERIFY: ...]` and list it in the notes.

## Example section (tutorial)

```markdown
## 3. Fix 1: grind finer, in big jumps (2:41-3:52)

Shot one ran in nineteen seconds. That's way too fast.
[B-ROLL: close-up of the blond, gushing stream]
[ON-SCREEN: "19 s = TOO FAST"]

Fast and sour means the water found it too easy to get through the coffee. So we grind finer, and at the start we jump big: three settings, not one.
[DEMO +6s: turn the dial from 10 to 7, no voice]

[BEAT: payoff - "remember the sour taste from the intro? Here's where it goes away."]
```

## Counter-example (what the template prevents)

```markdown
Intro
Hey guys welcome back to my channel, today we are going to talk about espresso and how to make it better, so make sure to like and subscribe and let's get into it!
Then explain grind size.
Then show some shots.
Outro.
```

No hook, no promise, a CTA before any value, and "then show some shots" gives the creator nothing to say or shoot.
