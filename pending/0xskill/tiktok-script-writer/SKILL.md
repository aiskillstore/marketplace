---
name: tiktok-script-writer
description: Writes complete, ready-to-film TikTok scripts from 15 seconds to several minutes. Covers a 1 to 3 second hook (spoken line, on-screen text and opening shot), timed retention beats, shot list, on-screen text, voiceover, sound cues, caption, hashtags and a CTA, in the right format (story time, tutorial, green screen, POV skit, stitchable prompt, listicle, myth-bust). Includes a timing script that sets beat timecodes from the voiceover word count. Use this whenever someone wants a TikTok script, a short-form video script, talking points to film, or a story turned into a TikTok, or wants their video to qualify for 1-minute monetization, even if they only say "help me make a video about X".
license: MIT. The full text is in LICENSE.txt
metadata:
  version: "1.0.1"
  updated: "2026-12-25"
---

# TikTok Script Writer

A TikTok script is not an essay read aloud. It is a timed plan for what the viewer sees, reads and hears every few seconds, built so that each beat gives a reason to watch the next one. This skill turns a topic, a story or notes into that plan: a beat table with timecodes, the hook, the shots, the on-screen text, the voiceover, the sound, and the caption, in one Markdown file the creator can film from.

## 1. Inputs (ask once, then work)

| Input | Why | If missing |
| --- | --- | --- |
| Topic and **payoff** (what the viewer has at the end) | Every beat serves the payoff; a hook promises it | Ask. Required. |
| Format | Changes the structure entirely (section 3) | Pick the best fit and say why in one line |
| Target length | Sets the word budget | Pick from the goal (section 4) and say so |
| Creator setup: on camera / faceless / voiceover; location; props | Shots must be filmable | Assume talking to camera |
| Goal of the video: follows, comments, saves, link in bio, product interest | Decides the CTA and the ending | Assume follows + comments |
| Monetization: does the creator want it to count for TikTok's Creator Rewards? | Rewards terms require at least 1 minute (section 4) | Ask only if the topic could go long |
| Account type: personal or business; is it a paid partnership? | Business accounts use the Commercial Music Library; paid content needs the disclosure toggle | Assume personal, unpaid |
| Proof and specifics: numbers, names, the real story details | Specific details are what make it watchable | Use bracketed placeholders, never invented facts |

If the user pasted notes, a transcript or a story, mine it for the specific lines and details before writing anything new.

## 2. Workflow

1. **Write the payoff sentence:** "By the end, the viewer [knows/has/feels] ___." Then the tension: "They expect ___, but ___."
2. **Choose the format** (section 3) and the **length** (section 4).
3. **Draft three hooks** of different types (result-first, contrarian, question, story...), each with spoken line, on-screen text and opening shot. Pick one for the script and keep two as alternates for testing. Hook craft is in `references/retention-beats.md` §1.
4. **Lay out the beats** from the format's skeleton in `references/tiktok-formats.md`, then apply the retention rules in `references/retention-beats.md` (visual change every few seconds, re-hooks, payoff placement, ending).
5. **Write the beat table** using `references/script-template.md`: one row per beat with visual, on-screen text, voiceover and sound. Write the voiceover the way the creator talks: short sentences, contractions, no lecture voice.
6. **Time it** with the script (section 5), fix beats that run long, and fill in the timecodes.
7. **Write the caption, hashtags and CTA** (section 6), the shot checklist, and the notes.
8. **Run the safety pass** (section 7), save the file, reply with the path and next steps.

## 3. Formats

Pick one. Full skeletons, example beats and pitfalls are in `references/tiktok-formats.md`.

| Format | Use when | Core skeleton |
| --- | --- | --- |
| **Story time** | A personal moment with stakes | Drop into the peak moment → rewind for context → escalation → twist/turn → lesson or punchline → loop line |
| **Tutorial / how-to** | Teaching a process | Show the result → why it matters → steps with a visual per step → common mistake → result again → save CTA |
| **Green screen** | Reacting to an image, chart, headline, screenshot or your own photo | Show the thing → your take in one line → evidence on the background → so-what → question to comments |
| **POV / skit** | A relatable situation, humour, niche in-jokes | On-screen "POV:" setup → escalating beats → reveal or punchline → loop |
| **Stitchable prompt** | You want other creators to respond | The prompt question or challenge in the first seconds (others clip only a short opening) → your own answer → explicit invite to Stitch |
| **Listicle** | 3 to 5 tips, tools, mistakes | Number promise → items, strongest last but one, best kept for last → recap → CTA |
| **Myth-bust** | A common belief is wrong | Myth on screen → "here's what's actually true" → proof → what to do instead |

## 4. Length and word budget

Choose the length from the goal, not from habit:

- **15 to 30 s**: one idea, one payoff. Good for POV, quick tips, Photo-style reveals.
- **30 to 60 s**: most tutorials and stories. Enough room for one re-hook.
- **60 s and longer**: deep tutorials, full stories, and any video meant to count for TikTok's Creator Rewards Program. The program's terms define an eligible video as at least 1 minute long and, in TikTok's published terms, exclude Duets, Stitches, Photo Mode posts and sponsored content (sources in `references/tiktok-facts.md`). If the creator wants Rewards, aim for about 65 to 90 seconds so trims in editing do not drop it under a minute, and do not write it as a Stitch.

Word budget at a brisk TikTok delivery of about 2.7 to 3 words per second (roughly 160 to 180 words per minute): 15 s ≈ 40 words, 30 s ≈ 85, 45 s ≈ 125, 60 s ≈ 170, 90 s ≈ 250. Silent visual beats (a reveal, a hold on the result) add time without words; mark them `[hold 2s]` so the timer counts them. These rates are craft guidance; the creator's real pace wins, so pass it to the timer with `--wpm`.

## 5. Time the script

`scripts/time-script.mjs` reads the beat table, estimates each beat's length from its voiceover word count (or a `[hold Ns]` marker), and prints timecodes, the total, and warnings (hook over 3.5 s, a beat long enough to need a visual change, total outside the target). With `--write` it fills the Time column in place. Node 18 or newer, no install:

```sh
node scripts/time-script.mjs script.md --target 40-50
node scripts/time-script.mjs script.md --wpm 150 --target 65-90 --write
node scripts/time-script.mjs --help
```

The beat table must keep the template's header row: first cell `#`, with `Time` and `Voiceover` columns (other headers may be translated; if `Time`/`Voiceover` are translated too, pass `--time-col` and `--vo-col`). If you cannot run scripts, count words by hand with the rates in section 4.

## 6. Caption, hashtags, CTA

- **Caption:** the first line does the work, because the feed shows only the start of it. Restate the hook's promise or add the context the video assumes, and use the words people would search for. Then one or two lines of value or context. TikTok's posting API accepts up to 2,200 characters for a video caption; the app's own limit may differ, so keep it short regardless.
- **Hashtags:** 3 to 5 specific ones that describe the content and audience (niche + topic + format), not generic reach tags. This is guidance; TikTok publishes no magic number.
- **CTA:** one ask, matched to the goal and the format. Specific beats generic: "Comment the step you get stuck on" beats "Like and follow". Only promise a part 2 if the creator will make it. Put a spoken or on-screen CTA before the final beat, not after the payoff when viewers are already leaving.

## 7. Safety and platform pass

Check these before saving; note anything relevant in the file's Notes section. Details and sources in `references/tiktok-facts.md`.

- **Dangerous acts:** TikTok's community guidelines do not allow content that shows or promotes dangerous activities or challenges. Do not script stunts, risky "challenges" or unsafe use of products as something to copy.
- **Claims:** health, money and legal claims stay true and non-absolute ("what worked for me", "talk to your doctor"), with no invented statistics.
- **AI content:** if the video will use realistic AI-generated or significantly AI-edited people or scenes, the creator must label it (TikTok's AI-generated content label).
- **Paid partnerships:** sponsored content needs the commercial content disclosure toggle on (TikTok's Branded Content Policy), and some industries are prohibited for branded content.
- **Music:** business accounts should use sounds from TikTok's Commercial Music Library; general-library songs are not pre-cleared for commercial content. Suggest a sound *type* (for example "upbeat lo-fi, low under voice") rather than naming a specific trending song.
- **Other people's content:** for green screen and reactions, use the creator's own photos, public information they can show, or material they have the right to use, and add their own commentary. TikTok's guidelines say unoriginal or reused content without anything new is not eligible for the For You feed.

## 8. Output

One Markdown file, for example `tiktok-script-<topic-slug>.md`, following `references/script-template.md`:

1. Header: format, target length, estimated length (from the timer), pace used, goal.
2. Hook: the chosen hook (spoken / on-screen / shot) plus two alternates.
3. Beat table with timecodes.
4. Caption, hashtags, CTA.
5. Shot checklist (what to film, props, b-roll), grouped so the creator can film efficiently.
6. Notes: assumptions, placeholders to fill, safety notes.
7. Next steps (three or four bullets: film the alternates, what to check in analytics, how to reuse the script).

Write everything in the language the user wrote in, unless they ask for a different language for the video itself; then the spoken lines and on-screen text use the video's language and the notes use the user's.
