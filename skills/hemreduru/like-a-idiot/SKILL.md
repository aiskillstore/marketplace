---
name: like-a-idiot
description: Audit UI simplicity and usability for first-time, busy or nontechnical users before a demo or release. Use when asked to simplify a confusing interface, review a user flow, or check if someone can finish a task without help. Works with screenshots, code, prototypes and running apps.
license: MIT
metadata:
  author: hemreduru
  version: "1.0.0"
  tags: "ux-audit, usability-testing, ui-design, accessibility, product-design"
---

# like-a-idiot

Assume the person using the product is good at their job, in a hurry, and unfamiliar with our vocabulary. The joke is on the person who designed the mystery button. Keep the report respectful.

## Start with a job

Identify the role, goal, starting point and observable outcome. For a broad review, choose up to three frequent or consequential jobs and assess each separately. For a single screen, stay with the requested task. Infer reasonable defaults from the material and label assumptions. Ask only if the answer changes the audit materially.

Turn a developer instruction such as “Open Settings and select Reschedule” into “Move Friday's visit to Monday and make sure the customer knows.” Write down what success means, including what should stay unchanged.

## Pick the evidence you have

- **Screenshot or mockup** — Check hierarchy, words, grouping, ambiguous values and visible state. Identify the exact control. Suggest a test for anything that requires interaction.
- **Code** — Trace the visible control to its actual outcome. Cite file and line where available. Separate code evidence from a running test.
- **Running UI** — Try the shortest plausible path using authorized test data. Record what you did, what persisted and any detour. Stop before a real send, purchase, deletion or other unapproved effect. Use fixtures for destructive, repeated or unreliable-network trials.
- **Person doing the task** — Give only the goal. Stay quiet. Note the first hesitation, wrong turn, repeat or request for help. Record coached steps as failures for unaided use. Never invent participants, quotes, timings or success rates.

## Run the eight demo gates

Read [the checklist](references/checklist.md) for the numbered gates and detailed checks. For each job ask whether the person can **explain the screen, start, finish, identify the target, predict the effects, verify completion, recover from mistakes and resume after interruption**.

Use **Pass** for direct supporting evidence, **Fail** for an observed contradiction, **Unverified** for insufficient evidence and **N/A** for a step that genuinely does not apply. Say why. A visible affordance alone cannot prove a person's understanding. Label a heuristic review as such.

For a focused review, follow the applicable sections. For a full audit, account for all 60 checks per job, grouping passes and N/A by number. Choose realistic trials where they matter.

- **Glance** — Show the screen briefly, then ask what the person would do first. If three actions compete, find the one decision that should dominate.
- **Interruption** — Look away through the notification. Switch tasks, return, then check the target, saved state and draft. A disappearing toast is a poor memory aid.
- **Mistake** — Try one invalid input and a correction. With safe fixtures, test a duplicate tap and a failed connection. Verify the actual result before retrying.
- **Repetition** — Walk the next item through the same flow. Count repeated choices, focus jumps and retyping. Compare mouse, Enter and touch where supported. Check whether scrolling changes a focused value.
- **Small screen** — Use realistic long values, the phone keyboard and zoom. Verify the primary action, current target and outcome stay accessible.

## Make the smallest useful recommendation

Prioritize wrong actions, data loss, unexpected charges and blocked tasks. Then address repeated friction. Prefer plain outcome labels, trusted defaults, fewer choices up front and durable status. Preserve necessary safeguards, expert paths and familiar workflows. A hidden essential action is still a problem on a beautiful screen.

For an audit, report findings. When asked to implement, make the smallest change that addresses the cause, then rerun the failing path and one adjacent path. If someone needed coaching, ask for a fresh unaided trial before marking that gate passed.

## Return a decision

Lead with the **job**, **evidence** and one verdict per job.

- **Hold** — Any applicable demo gate failed, or any check exposed a blocked task, credible data loss, a wrong operation or an unexpected financial effect.
- **Needs verification** — No hold condition was observed, but an applicable gate lacks evidence.
- **Ready for demo** — Every applicable gate passed and there are no known blockers. State what was outside the review.

Give the top findings first. For each, include the location and check number, evidence, user consequence, smallest fix and a concrete retest with an expected result. Distinguish observed failures from risks to test. Include outstanding gate numbers. Skip percentage scores and filler. Use the user's language.

For a sample report or a borderline verdict, see [the worked example](references/example.md).
