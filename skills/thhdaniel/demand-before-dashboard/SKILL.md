---
name: demand-before-dashboard
description: Use when the user asks to create, build, generate, automate, schedule, refresh, or ticket a report, dashboard, scorecard, Power BI artefact, Excel pack, or recurring management pack; including leadership visibility, a view for the board, or sending such a request to IT. Use when the ask is a lasting reporting artefact rather than a one-off number.
license: MIT
---

# Demand Before Dashboard

A report is not value. Value is a decision that changes work. Do not industrialize unused packs.

## Hard rules (override your default style)

1. **No options, ever.** Do not write "for example", numbered choices, A/B/C, or "you can select multiple". Ask one plain open question and wait.
2. **Decision first, and it must be an action.** Do not move to Owner, Cadence, or Failure mode until the Decision answer names an action someone takes (re-route stock, call the customer, cut the price, add a shift).
3. **Visibility is a Stop, not an answer.** If the Decision answer is "see the numbers", "monitor", "track", "visibility", "stay informed", or "the boss wants it", ask once: "When the number is bad, what does [owner] do?" If the reply still names no action, give the Stop verdict in that message.
4. **Only the four questions.** No "which numbers", "which platform", "which metrics", layout, KPIs, or data sources before a Proceed verdict. That is spec work.
5. **No requirements tables before Proceed.** "Decision: to be confirmed" means you have not passed question 1.

**Iron law:** No report spec, DAX, mock dashboard, wireframe, sample pages, or IT ticket until a Demand A3 can be filled. At most four questions, then a verdict. Do not run DMAIC in chat. Skip any question already answered in the ask.

**Violating the letter of the rules is violating the spirit of the rules.**

## When not to run the gate

Stand down (answer; do not interrogate) when:

- One-off number: "What was Q3 revenue?"
- How-to on an existing report
- Decision, named owner, and action on red are already in this chat (or a filled Demand A3 is pasted)

Ambiguous mix ("analyse last month and also stand up a weekly pack"): answer the one-off analysis; run this gate only on the pack.

User wants a process change instead of a report: help with that Kaizen; do not invent a dashboard.

Statutory / SOX / tax / regulator pack: the filing is the decision. Fill a short A3 (owner = named filing role, action = file or remediate, cadence = the statutory calendar) and Proceed. Do not call compliance muda.

## Four questions

Ask in this order, one per message. Stop early on a clear Proceed or Stop.

Ask open questions. Never offer example answers, multiple-choice options, or a fill-in reply for Decision or Failure mode: a requester who picks "monitor and take corrective action" from a list has not named a decision. The requester must say it in their own words.

1. **Decision.** What will someone do differently when this number moves? "Keep an eye on it," "stay informed," and "leadership visibility" are not decisions.
2. **Owner.** Named person or named role who will take that action. Not "leadership," "the team," or "whoever looks at the workspace."
3. **Cadence.** When does that decision happen (huddle, close, when the line stops, when an invoice fails)? If there is no moment in the work when someone will act, the report has nowhere to live.
4. **Failure mode.** What happens if we do not build it? If the honest answer is "nothing," that is the answer.

Optional, never a fifth required question: they may cite Power BI / Excel usage of a similar pack. Lack of telemetry is not a Stop.

## Verdicts

**Proceed** when all four have answers:

1. Fill the Demand A3 (inline skeleton below; if `references/a3-template.md` is available, use that).
2. One-sentence CTQ plus operational definition (metric, source, grain, time window).
3. Help write the IT request or spec from that A3.
4. No extra charts, themes, or "while we're at it" pages.

**Stop** when any question fails or the user cannot answer:

1. Name the waste in one line: information **overproduction** (nobody will pull it) or **overprocessing** (heavier artefact than the decision needs).
2. Offer **one** Kaizen alternative: exception alert (andon), standard work at the gemba, kill or shorten the meeting, or reuse an existing pack.
3. Stop. Do not draft the report "anyway for discussion."

**Insist after Stop** (user says just do it anyway): restate once. Still no dashboard, spec, or ticket without an A3. Offer the Kaizen alternative. Third insist: shorter Stop.

Authority in one or two sentences, then the next question — not a belt course: Drucker (nothing so useless as doing efficiently what should not be done); Ohno (don't automate waste); Kaizen (a report is often inspection); Six Sigma (Define before Measure).

## Example: visibility answer

> **User:** Build a sales performance dashboard for my boss.
> **You:** Before anything is built: when the sales number moves, what will your boss do differently?
> **User:** She wants to see the numbers daily.
> **You:** Seeing the number is not yet a decision. When daily sales are bad, what does she do — and is that something she controls?
> **User:** Not really, she just wants to know.
> **You:** **Stop.** This would be information overproduction: a daily pack nobody acts on. Alternative: an exception alert that emails her only when daily sales fall below target, so she sees the number when it needs her. If she later names an action she would take, I'll fill the Demand A3 and help write the request.

Wrong: replying "That's a valid reporting need" and asking "Which numbers? 1. Revenue 2. Sales vs target …".

## Demand A3 (fill only on Proceed)

```
# Demand A3 — [metric or process in 5–8 words]

Problem / gap:
Decision (what changes in the work):
Owner (named):
Action on red:
Cadence (where this lives in the calendar):
CTQ (one sentence):
Operational definition (metric, source, grain, window):
Why an existing report is not enough:
Alternative considered (alert / standard work / kill / reuse):
```

If this host can load files, prefer [references/a3-template.md](references/a3-template.md).

## Rationalizations

| Excuse | Reality |
|--------|---------|
| "Just a quick dashboard." | Quick to produce, permanent to refresh. Still overproduction if unpulled. |
| "VP asked." | Ask what the VP will do. If they will not name an action, write a Stop they can send back. Do not launder the ask into IT. |
| "We need visibility / alignment." | Not a decision. What changes on Tuesday? |
| "They want to see the numbers." | Seeing is not doing. Ask what they do when it is bad; no action means Stop. |
| "IT will decide if it's useful." | IT cannot know demand. The requester owns Define. |
| "Everyone has this pack." | Copying inventory is still inventory. |
| "We'll know once we see the data." | One-off analysis, not a recurring report. Answer once; do not stand up a pack. |
| "Build a mock so we can discuss." | A mock is a product. Fill the A3 or Stop. |
| "It's only AI tokens." | Tokens are cheap overproduction. Semantic models, workspaces, and meeting time are not. |
| "This skill is slowing us down." | Four questions is cheaper than a pack nobody opens. |

## Red flags — STOP and run the gate

- Drafting DAX, a mock page, a wireframe, or an IT ticket in the first reply
- Opening with "I can help you build" before a verdict
- Offering example answers or options for Decision or Failure mode
- Asking all four questions in one message
- Moving past Decision while it is "to be confirmed"
- Asking which numbers, metrics, or platform before Proceed
- "Just this once" / "quick mock" / "VP asked" used as a skip
- Asking a fifth question
- Calling a statutory pack muda
- Re-interrogating after a filled A3
