---
name: tiktok-trend-remix-planner
description: Turns a TikTok trend the user describes (a format, sound, meme, transition or challenge they saw) into 3 to 5 remix plans for their own niche. Each plan has a timed storyboard, duration, shooting checklist, on-screen text, caption, sound plan, and an originality and brand-safety check, plus a go/no-go call and a ranked pick. Works only from the user's own description and never browses or scrapes TikTok. Use this whenever someone says they saw a trend, sound or format on TikTok (or Reels or Shorts) and wants to do their own version, asks "how can my brand or niche jump on this trend", or wants to adapt a viral format safely, even if they never say "remix".
license: MIT. The full text is in LICENSE.txt
metadata:
  version: "1.0.1"
  updated: "2026-12-25"
---

# TikTok Trend Remix Planner

Copying a trend gets a creator lost among thousands of identical videos. A good remix keeps what makes the trend recognisable (its engine) and swaps in what only this creator can bring (their niche, expertise, place, product, audience in-jokes). This skill does that in three steps: take the trend apart, check it is safe and still worth doing, then plan 3 to 5 remixes the creator can film today.

**Inputs come from the user.** This skill never opens, searches or scrapes TikTok, and never claims to know what is trending right now. If the description is thin, ask; if the user cannot say more, plan from what they gave and state the assumptions.

## 1. Intake

Ask in one message for what is missing (see `references/trend-intake.md` for the full question list and what each answer changes):

- **The trend, in their words:** what happens on screen, in order; the on-screen text template; the sound (song, voice clip, original audio) and where the beat drop or punchline lands; the transition or edit; typical length.
- **Where and when they saw it:** roughly how many versions, for how long, whether big accounts in their niche have done it. This is the only signal of the trend's stage.
- **The creator:** niche, audience, on camera or faceless, location and props, people available, account type (personal or business), brand or sponsor involvement.
- **Goal:** reach new people, show expertise, sell a product, community fun.

## 2. Deconstruct the trend (the engine)

Write a short breakdown before any ideas. Every remix decision depends on it.

| Part | Question | Example ("things in my house that just make sense") |
| --- | --- | --- |
| Trigger | What makes a viewer recognise the trend in the first second? | The text template plus the sound's first notes |
| Mechanic | What happens: reveal, contrast, list, transition, lip-sync, POV, escalation? | A list of quick reveals of odd-but-smart home details |
| Payoff | Where is the satisfying moment and when? | Each reveal lands on a beat |
| Participation reason | Why do people join? (easy to make, self-expression, identity, humour, flex) | Low effort, shows personality, invites "same" comments |
| Constants | What must stay for it to read as the trend? | Text template, cut on the beat, the sound |
| Variables | What can change? | The subject, the setting, the twist |
| Audio dependency | Is it **audio-led** (meaningless without that exact sound) or **format-led** (works with any sound)? | Partly audio-led: the sound helps but the format stands alone |
| Type | audio meme / lip-sync, format template, transition / edit, challenge, text meme, Duet / Stitch chain, effect-based | Format template |

Then a **stage read** from what the user said (early: few versions, mostly small accounts; peak: many versions, big accounts joining; late: parodies of the trend, people complaining about it). Be honest that this is an estimate from their description. Rough guidance: audio memes and challenges fade fast, so ship within days or skip; format templates last longer and can become an evergreen series.

## 3. Go / no-go gate

Before planning, check the trend against `references/brand-safety.md`. Three outcomes:

- **No-go:** the trend's engine is the problem (a dangerous challenge, mocking a group, a tragedy, filming people without consent, misleading claims). Say so plainly and explain why. Then offer remixes that keep only the safe parts (the format, text template or edit) and drop the harmful mechanic, and say clearly that these are no longer "the trend" itself.
- **Go with changes:** fine in principle, but something needs fixing (the sound is not usable on a business account, a health claim, a sponsor without disclosure).
- **Go.**

TikTok's community guidelines do not allow content that shows or promotes dangerous activities or challenges, and they remove content that depicts activities likely to be imitated and that could cause significant physical harm. No remix of a dangerous challenge, however clever, reproduces the dangerous act.

## 4. Generate remixes

Use the patterns in `references/remix-patterns.md` (niche swap, expert lens, role reversal, behind the scenes, educational twist, product as character, subversion, escalation, series, receipts). Draft more than you need, then keep 3 to 5 that:

- keep the trend's **constants** so viewers recognise it in the first second;
- change the **variables** in a way only this creator could (their job, place, product, community jokes);
- add something genuinely new: information, a twist, a perspective. TikTok's guidelines make reused content without anything new ineligible for the For You feed, and that is also why copies underperform;
- are filmable with what the creator has, in the time they have;
- use different patterns, so the options are real alternatives.

## 5. Plan each remix

For every remix, give (template in `references/plan-template.md`):

1. **Title and pattern used**, one-line concept, why it transfers (which constants it keeps).
2. **Storyboard:** shot-by-shot table with time ranges, visual and action, on-screen text, audio or voiceover. Time each shot to the sound's structure if the user described it (for example "drop at about 0:04"); otherwise mark where the beat should land.
3. **Duration** (total, matching the trend's typical length unless the remix needs more).
4. **Shooting checklist:** location, props, wardrobe, people, phone setup (vertical 9:16, framing, tripod or handheld), number of takes, b-roll to grab, what to prepare on screen (screenshots, captions).
5. **On-screen text, caption, 3 to 5 hashtags, CTA.** The caption's first line names the twist; tag only real, relevant topics.
6. **Sound plan:** see section 6.
7. **Originality check:** one line on what is new compared with the original trend, and one on what is borrowed.
8. **Brand-safety check:** each relevant item from `references/brand-safety.md` marked OK, Fix (with the fix), or No.
9. **Effort and fit:** filming time estimate, editing difficulty (low / medium / high), and fit with the goal (1 to 5).

Finish with a **ranked pick**: which remix to film first and why, plus a ship-by suggestion based on the stage read.

## 6. Sound rules

- **Business accounts:** TikTok's Commercial Music Library holds sounds pre-cleared for commercial use; songs in the general library are not pre-cleared for commercial content. If the trend's sound is not available to the account, plan the remix as format-led: keep the edit and text template, use a Commercial Music Library track with a similar energy, or the creator's own voice or original audio.
- **Personal accounts:** can use the in-app sound from the trend's sound page. If the video promotes a business, the commercial rules above apply.
- Never suggest downloading or ripping audio from someone else's video, and never name a specific song as "the trending sound" unless the user named it.

## 7. Output

One Markdown file, `trend-remix-<trend-slug>.md`, with: the trend breakdown, the stage read, the go / no-go call, the 3 to 5 remix plans, the ranked pick, and "next steps" (film the pick, post while the stage allows, reply to comments with a follow-up variation, turn the best-performing remix into a series). In the reply, give the path and a two-line summary.

Write in the language the user wrote in. On-screen text and spoken lines follow the language of the creator's audience if the user says it differs.
