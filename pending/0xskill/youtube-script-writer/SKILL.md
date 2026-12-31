---
name: youtube-script-writer
description: Writes complete, shoot-ready scripts for long-form YouTube videos from a topic, outline, notes or research - a hook that pays off the title and thumbnail inside 30 seconds, a clear promise, a retention structure matched to the format (tutorial, list, story, review, explainer), a beat every 60-90 seconds, B-roll, on-screen text and sound cues, a CTA and end-screen bridge - and times every section with a bundled runtime estimator. Use it whenever a creator wants a YouTube script, video script, voiceover, talking points turned into a script, a better intro or hook, or a video planned to a target length, even if they just say "help me write my next video" or paste bullet notes.
license: MIT. The full text is in LICENSE.txt
metadata:
  version: "1.0.1"
  updated: "2026-12-25"
---

# YouTube Script Writer

Turn what the creator knows (a topic, notes, research, an outline, a rough draft) into a script they can read on camera and an editor can cut from: timed, structured for retention, with every visual cue written in.

A good YouTube script is not an essay read aloud. It confirms the click in the first seconds, promises something specific, delivers it in an order that keeps giving the viewer a reason to stay, and tells the editor what is on screen at every moment. This skill gives you the structure; the creator's knowledge and voice fill it.

Write the script in the language the user writes in. The bundled files are in English; the output is not.

## 1. Pin down the brief

Extract these from the request; ask only for what you cannot reasonably infer, and state your assumptions at the top of the script.

| Item | Why | Default if not given |
| --- | --- | --- |
| Topic and the viewer it is for | Every line is written to that person | Infer from the topic, say so |
| Format | Picks the retention structure | Infer: "how to" = tutorial, "best X" = list, "I tried" = story, "X vs Y" / "is X worth it" = review, "why" = explainer |
| Target length | Sets the word budget (minutes × wpm) | Ask if it matters; otherwise pick the shortest length that delivers the promise |
| Source material | Facts, numbers, steps, results | Use only what is given or common knowledge; mark anything uncertain `[VERIFY: ...]` |
| Title and thumbnail (if decided) | The hook must pay them off | Propose a working title + thumbnail idea so the hook has something to match |
| Voice | The creator must sound like themselves | Match their writing in the request (casual, dry, energetic); ask for a past script if voice matters |
| CTA goal | Subscribe, a resource, a product, the next video | One soft CTA + a bridge to a next video |
| Sponsor / branded content | Placement and disclosure | Ask; never invent a sponsor |

Never invent results, statistics, prices, quotes or personal anecdotes and present them as the creator's. If the script needs one, leave a slot: `[YOUR STORY: the time your first attempt failed]` or `[VERIFY: current price]`.

## 2. Lock the promise and the packaging

Write one sentence: "By the end, the viewer will [have/know/see] ___." Then a working title and thumbnail idea that sell exactly that. If the creator already has a title/thumbnail, quote them and design the hook to match.

This matters because YouTube's audience retention report measures the **Intro** (share of viewers still watching after 30 seconds) and describes a high intro as the first 30 seconds matching what the thumbnail and title promised. A hook that ignores the packaging loses people; packaging the video does not deliver is also against YouTube's spam policy.

## 3. Write the hook (first ~30 seconds)

Follow `references/hooks.md`: confirm the click, raise the stakes, make the promise, open a loop. Then write **2-3 alternative hooks** using different patterns (result first, problem mirror, contrarian, challenge, question, story in motion) so the creator can choose. No channel intro, no "like and subscribe", no "in today's video" before the promise.

## 4. Choose the structure and outline the beats

Pick the structure for the format from `references/retention-structures.md` and outline sections before writing narration:

- Section name, what the viewer gets from it, the proof/visual, its target length.
- A beat (re-hook, pattern interrupt, payoff, open loop, stakes reminder) at least every 60-90 seconds of narration.
- Every open loop from the hook has a payoff later; mark both.

Budget words per section: `minutes × wpm`. At the default 150 wpm, a 10-minute video is about 1,500 spoken words. Leave time for demos with no narration (`[DEMO +20s: ...]`).

## 5. Write the script

Use the markup in `references/script-template.md` exactly, so it can be timed and shot:

- Narration as plain paragraphs, written for the ear: short sentences, contractions, "you", one idea per paragraph, the key word at the end of the sentence.
- `[B-ROLL: ...]`, `[A-ROLL]`, `[ON-SCREEN: "..."]`, `[SFX: ...]`, `[MUSIC: mood]`, `[DEMO +Ns: ...]`, `[CUT]`, `[BEAT: type - ...]`, `> Note:` for the creator.
- On-screen text: 2-6 words, quoted exactly, reinforcing the point being said (numbers, the rule, the mistake).
- B-roll: concrete and shootable ("close-up of the dial moving from 10 to 7"), not "relevant footage".
- Music cues describe a mood; never name a copyrighted track.
- Sponsor read (if any) after the first payoff, not before the promise; include a plain disclosure line and remind the creator to declare paid promotion in YouTube Studio.

### The close

Deliver the last payoff, give ONE call to action tied to what the viewer just got (a download, a question for the comments, subscribing for the next part), and bridge to one specific next video. YouTube end screens can only be placed in the last 5-20 seconds (video at least 25 seconds long), so write the bridge line to run under them. Do not end with "that's it, bye" over dead air.

## 6. Time it and fix the pacing

Run the estimator on the finished script:

```sh
node scripts/estimate-runtime.mjs script.md --target 10:00
node scripts/estimate-runtime.mjs script.md --wpm 165   # the creator's measured pace
```

It prints a table of sections with words, start/end times and beats, and warns when:

- the first (hook) section runs past ~0:30,
- narration runs more than 90 seconds without a `[BEAT]` or a new section,
- the total is more than 15% off the target.

Fix every warning (cut, split a section, add a beat) and rerun. Then copy the start-end times into the section headings (`## 3. Fix the grind (2:41-3:52)`). If Node is unavailable, estimate by hand at 150 words per minute and say so. The speaking rate is a default, not a YouTube rule; tell the creator how to measure theirs (read 150 words aloud at recording pace and time it).

## 7. Deliver

Write `script.md` and give, in this order:

1. **Header notes**: format, target and estimated length, viewer, promise, title + thumbnail idea, assumptions.
2. **The script** in the template markup, section times filled in.
3. **Alternative hooks** (2-3, labelled by pattern).
4. **Runtime table** from the estimator (paste its output).
5. **Shot and asset list**: A-roll setups, B-roll shots, screen recordings, graphics/on-screen text, grouped so the creator can shoot in one pass.
6. **Verify list**: every `[VERIFY]` and `[YOUR STORY]` slot.
7. **Next steps** (short): record a 150-word pace test, shoot from the shot list, cut on the `[CUT]` marks, build chapters from the section times, and check the Intro moment and dips in the retention report after publishing.

## Quality bar

- The first 5 seconds show or say what the title/thumbnail promised.
- The promise is one specific sentence and is fully paid off before the close.
- Every section has at least one visual instruction; no "relevant B-roll".
- Beats at least every 60-90 seconds of narration (estimator shows no gap warnings).
- Runtime within 15% of the target, or the gap explained.
- No invented facts, numbers or anecdotes; slots and `[VERIFY]` marks instead.
- It sounds like the creator, read aloud.

## References

- `references/hooks.md`: the four hook moves, seven hook patterns with when-to-use, counter-examples, checklist.
- `references/retention-structures.md`: section maps for tutorial, list, story, review and explainer videos, and the beat types.
- `references/script-template.md`: the exact markup, a skeleton, an example section and a counter-example.
- `references/youtube-facts.md`: the YouTube rules used here with official sources, and what is only guidance (speaking rate, beat spacing).
