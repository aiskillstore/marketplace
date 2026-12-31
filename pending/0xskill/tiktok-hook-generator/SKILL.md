---
name: tiktok-hook-generator
description: Generates 20+ scroll-stopping TikTok hooks for one video topic, grouped by hook type (contrarian, result-first, question, list, story, and more). Every hook comes with the spoken first line, the on-screen text and the opening shot, then a ranked top 3 and a simple test plan. Use this whenever someone wants hooks, openers, first lines, intros or the first 3 seconds for a TikTok (or a Reel or Short), says their videos get swiped away early, or is about to film a short video and has not nailed the opening, even if they never say the word hook.
license: MIT. The full text is in LICENSE.txt
metadata:
  version: "1.0.1"
  updated: "2026-12-25"
---

# TikTok Hook Generator

A hook is the first one to three seconds of a video: what the viewer **sees**, **reads** and **hears** before deciding to stay or swipe. TikTok's own creative guidance says to hook viewers in the first three seconds and to put captions or on-screen text in the video so it lands with the sound off (sources in `references/sources.md`). That is why every hook here has three parts, not one clever sentence.

The deliverable is one Markdown file the creator can film from: 20 or more hooks in at least five type groups, each with a spoken line, on-screen text and an opening shot, plus a ranked top 3.

## 1. Get the inputs (ask once, then work)

You need four things. If the user already gave most of them, do not interrogate them: state your assumptions in one line at the top of the file and go.

| Input | Why it matters | If missing |
| --- | --- | --- |
| **Topic and payoff**: what the viewer actually gets by the end | A hook is a promise. If the video cannot pay it off, the hook is clickbait and viewers leave angry. | Ask. This one is required. |
| **Audience**: who should stop scrolling | "Busy nurses" and "skincare beginners" need different words for the same topic. | Infer from the niche and say so. |
| **Setup**: on camera, faceless (hands, screen, b-roll), voiceover, text only; location and props | Opening shots must be filmable by this creator. A faceless account cannot open on a face. | Assume talking-to-camera and say so. |
| **Proof**: numbers, results, credentials, before/after, mistakes made | Specific proof is the strongest hook material there is. | Use bracketed placeholders like `[X days]`. Never invent stats. |

## 2. The three channels

Each hook has three parts that agree on one promise but do different jobs. Copying the same sentence into all three wastes two of them.

| Channel | Job | Rules of thumb |
| --- | --- | --- |
| **Spoken first line** | Creates the tension or curiosity | About 10 words or fewer, so a brisk speaker says it in about 3 seconds. Starts with the interesting part, never with a greeting. |
| **On-screen text** | Makes the promise readable with sound off, and names the topic for people who read before they listen | About 7 words or fewer. Can be the topic label ("Retinol + vitamin C?") while the voice delivers the twist. |
| **Opening shot (0 to 1 s)** | Gives the eye a reason to stay: motion, a result, a problem in progress, an odd object | Something is already happening in frame 1. No logos, no intro cards, no "sitting down to start". Must match the creator's setup. |

These limits are craft guidance, not TikTok rules. The checker script uses them as defaults and lets you change them.

## 3. Hook types

Use at least five groups with at least four hooks each. The first five are required because they cover different viewer motives; add others when they fit the topic. Formulas, examples from different niches and weak versions are in `references/hook-formulas.md`; read it before drafting.

1. **Contrarian / myth-bust**: challenges a belief the audience holds ("Stop doing X").
2. **Result-first**: opens on the outcome, then promises the how ("$18,400 of debt, gone in 14 months").
3. **Question**: a question the viewer cannot answer without watching. Not yes/no, not rhetorical.
4. **List / number**: a specific count that sets an expectation ("3 signs your starter is ready").
5. **Story**: drops into the middle of a moment with stakes ("The day my manager called me into the walk-in...").
6. Optional groups: **Mistake / warning**, **Call-out** ("If you have oily skin..."), **POV / relatable**, **Comparison / test** ("$4 vs $40"), **Secret / insider**, **Challenge / stakes**.

## 4. Process

1. **Find the tension.** Write one sentence: "The viewer believes or wants ___, but actually ___." Every strong hook is a way into that gap. If the user's topic has no gap, find one in their proof (a surprising number, a mistake, a cost).
2. **Mine raw material.** List the specific nouns and numbers you can use: amounts, time frames, ages, product names the user gave, the exact mistake, the enemy (a myth, a habit, an industry practice). Specific beats general every time.
3. **Draft wide, then cut.** Draft about 30, keep the best 20 to 30 so each group has at least four. Vary sentence shape within a group; four hooks that differ by one word count as one.
4. **Pass every hook through the gates** in section 6. Rewrite or delete the ones that fail.
5. **Rank the top 3** with the scorecard in section 5. Prefer hooks from different groups so the creator can test different motives, not three versions of the same idea.
6. **Run the checker** on the saved file (section 7) and fix what it flags.
7. **Save** the file and give the short "next steps".

## 5. Scorecard for the top 3

Score each candidate 1 to 5 on five criteria and show the numbers. This makes the ranking explainable and lets the creator disagree with a specific score.

| Criterion | 5 means |
| --- | --- |
| Clarity | Understood in one pass, with no context, sound off or on |
| Curiosity gap | Viewer has a question they need answered |
| Specificity | Contains a concrete number, noun or situation |
| Payoff match | The video can fully deliver what the hook promises |
| Visual pull | Frame 1 is interesting even before any words |

Total out of 25. For each top-3 hook also write one sentence on why it should work for this audience and one risk (for example "relies on the viewer knowing what retinol is").

## 6. Quality gates (with counter-examples)

Every hook must pass all of these.

- **No warm-up.** Cut greetings and announcements. Weak: "Hey guys, today I want to talk about credit card debt." Better: "I paid off $18,400 on a $52k salary. Here's the boring part nobody shows."
- **Promise the video can keep.** Weak: "This trick will clear your acne overnight." (It cannot, and medical claims like that are risky.) Better: "Why your vitamin C serum turns orange, and if it still works."
- **Specific beats vague.** Weak: "Some tips for better sourdough." Better: "Your starter isn't dead. It's hungry. Here's the 3-day fix."
- **Text and voice are partners, not twins.** Weak: on-screen text repeats the spoken line word for word. Better: text names the topic ("Starter not rising?"), voice delivers the twist.
- **The shot is filmable by this creator**, with things they have. Faceless creators get hands, screens, objects, places.
- **No bait-and-switch formats** the video does not follow (for example a "Part 1" with no part 2, or "wait for it" with nothing to wait for).
- **Honest proof.** Use only numbers and results the user gave. Placeholders in brackets otherwise, and say so in the notes.
- **Sensitive niches.** For health, money, legal and safety topics, the hook may be bold but the claim must be true and not a guarantee ("can help", "what worked for me", not "will cure"). Do not frame dangerous stunts or challenges as something to copy.

## 7. Check the file

The checker reads the hook tables (header row starting with `#`, columns: number, spoken line, on-screen text, opening shot), counts hooks and words, estimates spoken seconds, and flags warm-up openers, repeated openings and empty cells. Run it from the skill folder (Node 18 or newer, no install needed):

```sh
node scripts/check-hooks.mjs path/to/hooks.md
node scripts/check-hooks.mjs path/to/hooks.md --min 25 --wps 2.5 --max-seconds 4
node scripts/check-hooks.mjs --help
```

It exits with code 1 when there are errors (too few hooks, empty cells) and prints warnings for things worth a second look (long lines, repeated openings). Fix errors; use judgment on warnings. If you cannot run scripts in this environment, apply the same checks by hand.

## 8. Output

Write one Markdown file (for example `hooks-<topic-slug>.md`) using `references/output-template.md`. Keep the table header row as given (the first header cell is `#`) so the checker can read it; translate the other header cells if the user writes in another language. In the reply, give the path, the top 3 in one line each, and the next steps.

**Language:** write the hooks, notes and file in the language the user wrote in. If they ask for hooks in a different language from their message, follow that request.

## 9. Next steps (end of every file)

Keep it to three or four bullets, for example:

- Film the top 3 as separate takes of the same video body, then post the strongest one; keep the other two for a re-upload or a follow-up.
- Open the video's analytics in TikTok after a day or two and look at watch time (and the retention chart where your account shows one). If most viewers leave in the first seconds, the hook, not the topic, is the problem.
- Reuse losing hooks as on-screen text or as hooks for related videos; a hook that failed on one topic often works on another.
