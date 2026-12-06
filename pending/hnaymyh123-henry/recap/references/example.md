# Example: a recap that didn't land (fictional project ShelfMind)

> A fictional case used to demonstrate the writing. The project, people and numbers are made up; the failure mode comes from real long-running sessions.

## Background

ShelfMind lets AI agents run restocking and pricing for a small online bookstore. The user came back after about 22 hours (last message at 03-12 22:10, back at 03-13 20:15; meanwhile the AI kept working until 07:50 in the morning). After two small requests, they asked: "Recap the current status again."

## The answer they got (summary)

- First line: "Everything is waiting on tonight: the rehearsal has done 9 of its 14 days… after that it switches to daily live runs automatically"
- A "status" table: gross margin +3.1% for run-12, D-07 pending, about 3,200 reviews collected, 86 tests passing, quota usage
- "What I did today": turned off email alerts in the shop backend, scheduled a historical replay, restarted a scheduled job
- "Next": finish the rehearsal tonight, plus a list of to-dos for after going live
- "The only thing waiting on you is whether to upgrade the shop backend plan"

All accurate, and plenty of information. The trouble showed in the user's next two questions.

## The user's two follow-ups (= what this recap missed)

1. "Why run a 14-day rehearsal first, spread over several nights? Which part of the whole flow are we in right now? Where are the three thousand reviews stored? Why not let the manager read them itself?"
   - Missing the big picture: no idea where in the flow they are, or why the rehearsal exists.
2. "Didn't we agree the day before yesterday that it should adjust every day from real sales feedback? What you're describing sounds like simulation again."
   - Missing the philosophy as a yardstick, and no drift check. Looking back, the AI found that every round that day had been about the rehearsal and the replay. Reviews were being collected every day, but "let the manager read review text" was still on the to-do list, so the manager's daily calls only saw sales numbers. The user discovered the drift, not the recap.

## What early users asked of the format

- Big picture first, then the recent changes; don't open with a one-line summary.
- Write the philosophy as one paragraph, not as bullet points.
- About one screen, dense, in plain language.
- Draw the architecture as a diagram instead of telling it as history.

So the brief has five parts (what the project is → philosophy → current architecture → what we were doing before you left → next steps), runs about one screen, and reads like a colleague briefing you face to face.

## How this skill would write it (illustration)

> *As of 03-13 20:40. You were last here at 03-12 22:10; since then the AI got review collection running and the rehearsal reached day 9.*
>
> **What this project is.** ShelfMind lets AI agents run restocking and pricing for a small online bookstore, tracked on a simulated ledger without touching real inventory. A scout agent finds titles worth restocking from sales data; a manager agent reads the ledger every morning, decides how much to order and what to charge, and writes down its call for the day (which books will sell this week). Nightly jobs pull the data and the agents wake up in the cloud each morning, so your computer can stay off.
>
> **Philosophy.** Let the agents adjust every day from real sales feedback instead of replaying last year's data. In your words (03-11): "let it learn from what actually sells each day, not from simulations." So progress is judged on live results only, and we supply facts and tools, not the manager's decisions.
>
> **Current architecture.**
>
> ```
> External data: shop orders, customer reviews (new), search terms (new)
>   │ nightly jobs pull orders, collect reviews, settle the ledger
>   ▼
> Private repo: orders, reviews, ledger, daily calls
>   │ every morning at 8:00 the cloud agents wake up
>   ▼
> Manager ⇄ Scout (reviews not readable yet, still to be wired in)
>   │ submit orders and prices
>   ▼
> Nightly jobs settle on real sales
> ```
>
> One loop a day: data and settlement at night, decisions in the morning. The parts marked "new" came from your 03-12 request to use every kind of data. The rehearsal runs last month through the same loop for 14 days before going live, to make sure nothing breaks.
>
> **What we were doing before you left.**
> - Review and search-term collection: live since 03-12 and collecting every day, but the manager can't read it yet.
> - Rehearsal: 9 of 14 days done. It switches to daily live runs automatically after tonight, and its numbers aren't used for decisions.
> - You decided two things tonight: turn off the backend email alerts, and wait with the historical replay until there's a month of live data.
>
> **Next steps.** One gap against the philosophy: reviews are collected but never reach the manager, so its daily calls still see only sales numbers. And today's rounds went into side tracks like the rehearsal and the replay, while the live main line didn't move.
> 1. Wire reviews into the manager's inputs (recommended). Build it on a separate branch so tonight's rehearsal is untouched.
> 2. Let it run live for a week first to get a baseline, knowing the calls stay sales-only.
>
> Whether to upgrade the shop backend plan is your call, and there's no rush. Which way next?

## Mapping

| Where the old recap fell short | What this skill does instead |
|---|---|
| You can't tell what the project actually is | Part one explains what the project is and who does what |
| No idea where in the flow we are, or why there's a rehearsal | Part three draws the current architecture and marks recent changes |
| The user had to discover the drift | The philosophy sets the yardstick, and "Next steps" opens by comparing against it |
| Codes like run-12 and D-07 thrown in unexplained | Plain words, with unfamiliar terms explained on the spot |
