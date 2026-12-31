---
name: tiktok-app-marketing-kit
description: Builds an organic TikTok marketing kit for a mobile or web app from its name and selling points. Includes content angles, a hook library, a batch of UGC-style video scripts, Photo Mode carousel posts written slide by slide, a dated two-week posting plan (Markdown and CSV), and Spark Ads-ready variants of the best posts with the authorization steps, disclosure and music rules TikTok publishes. Use this whenever an app founder, indie developer or small growth team wants to market an app, get installs or sign-ups from TikTok, plan TikTok content for a product launch, write UGC scripts or briefs for creators, or prepare organic posts to boost as Spark Ads, even if they just say "how do I get users for my app on TikTok".
license: MIT. The full text is in LICENSE.txt
metadata:
  version: "1.0.1"
  updated: "2026-12-25"
---

# TikTok App Marketing Kit

Apps win on TikTok when a stranger sees, in the first seconds, a problem they have and the app solving it on a real phone. Feature tours and logo intros lose. This skill turns an app's name and selling points into a kit a founder or a small team can produce from on their own: angles, hooks, scripts, carousels, a dated posting plan, and the few posts worth boosting as Spark Ads later.

Everything is content. The kit never posts, never logs in to TikTok, and never scrapes trends or competitors; anything about the market comes from the user.

## 1. Intake

Ask once for what is missing; if the user gave most of it, list your assumptions at the top of the kit and proceed.

| Input | Why it matters |
| --- | --- |
| App name, platforms (iOS / Android / web), price model | CTA wording ("free on iOS"), what can be shown |
| The **job** in one sentence: who uses it to do what | Every angle starts from the job, not the feature list |
| Target user and the moment of pain ("3 a.m., can't remember if I took my meds") | Hooks and opening shots come from that moment |
| Top 3 features and the "old way" people use today (notes app, spreadsheet, a competitor category) | Old way vs new way is the strongest app angle |
| Proof the user actually has: ratings, user counts, reviews they have permission to quote, press | Used verbatim, never inflated; placeholders otherwise |
| Who films: founder on camera, faceless screen recordings, team, paid creators | Decides which templates are realistic |
| Capacity: posts per week | The plan must be something they will actually do |
| Account type (business or personal) and goal (installs, sign-ups, waitlist) | Music rules, CTA, what to measure |
| Category flags: health, weight loss, finance, dating, gambling, kids, alcohol | Extra policy limits apply (section 8) |

## 2. Workflow

1. **Positioning snapshot:** the job, the user, the pain moment, the old way, the one-line promise. Keep it to five lines; everything downstream uses it.
2. **Pick 4 to 6 angles** from `references/app-angles.md` that fit the app and the filming setup. For each angle: the idea, why this audience cares, the formats it suits.
3. **Hook library:** at least 20 hooks spread across the angles, each with spoken line, on-screen text and opening shot (section 4).
4. **Script batch:** at least 8 video scripts using the templates in `references/ugc-script-templates.md`, 15 to 35 seconds each, with timed beats.
5. **Photo Mode carousels:** at least 3 posts, written slide by slide (section 5).
6. **Two-week plan:** dated, built with `scripts/plan-calendar.mjs` (section 6).
7. **Spark Ads-ready section:** which posts to boost, hook and CTA variants, and the authorization steps (section 7, details in `references/spark-ads.md`).
8. **Policy pass** (section 8), then save and reply with paths and next steps.

## 3. What makes app content work

- **Show the phone early.** The app on screen (screen recording, phone in hand, over-the-shoulder) within the first 3 to 5 seconds, after a hook that names the problem. TikTok's ad guidance notes that quick demos with captions often outperform talking-head promos.
- **Problem first, app second.** Viewers care about their problem; the app is the answer, not the subject. "I kept forgetting my meds" before "Meet PillPal".
- **One feature per video.** A tour of five features is remembered as none.
- **Native over polished.** TikTok's own creative guidance says content that feels native, spontaneous and human performs best: phone camera, real rooms, real voice, captions on.
- **Repeatable series.** Solo founders cannot invent 20 new formats. Give them 3 or 4 templates they can refill every week ("Day N of building", "Things [app] does that you didn't know", "Rating your [x] setup").
- **Founder voice is an asset.** "I built this because..." earns trust that ads cannot buy, as long as it stays honest about being the founder.

## 4. Hooks

Each hook has three parts: spoken first line (about 10 words), on-screen text (about 7 words), and an opening shot where something is already happening (the pain moment, the result on screen, the phone in hand). TikTok's guidance is to hook viewers in the first three seconds. Group the hooks by angle; at least 20 in total, no two that differ by one word. Strong app hook shapes:

- Pain call-out: "If you've ever [pain moment], watch this."
- Old way vs new way: "I replaced my [old way] with one tap."
- Result-first: "[Outcome] in [time] with an app I built in my kitchen." (only real outcomes)
- Hidden feature: "Your [category] app can't do this."
- Founder confession: "I spent [time] building an app nobody downloaded. Then I changed one thing."
- POV: "POV: you finally [outcome the app enables]."

## 5. Photo Mode carousels

Photo Mode posts are swipeable image sets with a sound. They suit checklists, comparisons, "how it works" walk-throughs and screenshots. Structure:

1. **Slide 1, hook:** large text (about 7 words) over a strong image or the key screenshot.
2. **Slides 2 to n-1:** one idea per slide, with short text and a visual (screenshot crop, photo, simple diagram).
3. **One slide shows the app** doing the thing, cropped so the UI is readable on a phone.
4. **Last slide, CTA:** what to do and where ("Free on iOS, link in bio").

Guidance: 5 to 10 slides keeps the swipe-through high for most topics. TikTok's posting API accepts up to 35 images per photo post, a title up to 90 characters and a description up to 4,000 (sources in `references/spark-ads.md`, Sources table). Write each slide as: slide number, on-image text, visual description. Add a caption and a sound type (business accounts: Commercial Music Library).

## 6. Two-week plan

Build the plan as JSON, then let the script do the date arithmetic and the CSV, so weekdays and dates are always right:

```sh
node scripts/plan-calendar.mjs plan.json --start 2026-11-16 --out-dir ./kit --kit ./kit/tiktok-app-kit-<app-slug>.md
node scripts/plan-calendar.mjs --help
```

JSON shape (one object per post; `day` 1 is the start date):

```json
{
  "start": "2026-11-16",
  "days": 14,
  "posts": [
    { "day": 1, "time": "18:30", "format": "Video", "angle": "Old way vs new way",
      "hook": "I replaced my pill box with one tap.", "asset": "S1",
      "cta": "Free on iOS, link in bio", "spark": true, "notes": "Film at kitchen counter" }
  ]
}
```

It writes `posting-plan.csv` (opens in Sheets, Excel, Notion) and `posting-plan.md`, and warns when one angle dominates, a day has more than two posts, or (with `--kit`) an asset ID is missing from the kit. Rules for the plan itself:

- Match the user's capacity. Three good posts a week beat seven rushed ones.
- Mix angles: no angle above about 40% of posts, and not the same angle three times in a row.
- Front-load the templates the founder can film fastest, so week one actually ships.
- Each post names its metric to watch (for example: 3-second hold, profile visits, link clicks, comments asking "what app is this").
- Mark 2 to 4 posts as Spark candidates (`"spark": true`).

If Node is unavailable, compute dates carefully by hand and write the same CSV columns: Date, Weekday, Time, Format, Angle, Hook, Asset, CTA, Spark candidate, Notes.

## 7. Spark Ads-ready variants

Spark Ads run existing organic posts as ads, from the brand's own account or from creators who authorize their post; engagement from the boost stays on the original post. Read `references/spark-ads.md` before writing this section, and keep every platform statement to what it says. In the kit:

- **Which posts to spark:** the 2 to 4 candidates from the plan, with the rule for promoting them after posting (for example: a strong 3-second hold and comments asking about the app, judged after a few days).
- **Variants per candidate:** 3 alternative hooks (first 3 seconds re-cut or re-filmed) and 1 alternative CTA, with the body unchanged so the test isolates the hook. Note that each Spark variant must exist as a post on the account (or an authorized creator's account); variants that should not be posted organically can run as regular (non-Spark) In-Feed ads instead.
- **Ad-fit check:** TikTok's ad guidance recommends 21 to 34 seconds for most ads and a hook in the first three seconds; the caption of a Spark Ad comes from the organic post, and only about four lines show, so the first line must carry the message.
- **Creator posts:** if paid creators make posts, include the authorization steps (video code, duration options) and the disclosure requirement.
- **Objective:** the App Promotion objective supports app installs and retargeting; the ad's app name must match the store listing.

## 8. Policy pass

Run every item; put the relevant ones in the kit's Notes. Sources in `references/policy-checklist.md`.

- **Honest UGC.** "UGC-style" is a filming style (phone, first person, casual), not a disguise. The founder and team speak as the founder and team. Never script fake customer testimonials, fake reviews, or "I just found this app" from someone who built it.
- **Paid creators** must turn on TikTok's commercial content disclosure toggle. TikTok's Branded Content Policy prohibits branded content for some industries (for example weight-loss products and services, tobacco and nicotine, political advertising); if the app falls into one, say so plainly and plan around it (founder-led organic content, education without paid creators, and check TikTok's advertising policies before any ads).
- **Claims.** Use only proof the user gave. TikTok's advertising policies do not allow ads that promise or exaggerate results or show before-and-after effect comparisons; keep that standard for Spark candidates from the start.
- **Music.** Business accounts use the Commercial Music Library; general-library songs are not pre-cleared for commercial content. Suggest a sound type, not a specific trending song.
- **AI content.** Realistic AI-generated people, voices or scenes need TikTok's AI-generated content label; undisclosed AI content in ads can be rejected.
- **Fake UI.** No fake notification pop-ups, fake buttons or fake system dialogs in creatives meant for ads.
- **Other apps.** Comparisons stay factual; do not show a competitor's brand in a misleading way.

## 9. Output

Write `tiktok-app-kit-<app-slug>.md` from `references/kit-template.md`, plus `plan.json`, `posting-plan.csv` and `posting-plan.md` from the script, in one folder. Number every asset (S1 to S8 for scripts, C1 to C3 for carousels) so the plan, the scripts and the Spark section refer to the same IDs. Write in the user's language; if the target market speaks another language, write spoken lines and on-screen text in that language and say so.

End the kit with "Next steps": film the week-one scripts in one session, post on the plan, review after 7 days which angle held viewers longest, double down on it in week two, and only then spark the winners.
