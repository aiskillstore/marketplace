---
name: grilling
description: "Stress-test a GTM plan, product spec, or strategic decision through tight, frontier-based decision rounds with concrete recommendations."
---

# Grilling

*Adapted from `mattpocock/skills/skills/productivity/grilling` (MIT), tuned for Founder's Office and 0-to-1 GTM planning.*

Do **not** trigger this for routine asks where intent is already clear.

## Core Method: Design Tree in Rounds
Map the problem as a **design tree** where each decision unlocks downstream decisions.
- **Frontier:** Only ask questions whose prerequisites are already settled. Never ask a question that depends on another question still open in the same round.
- **Look up facts yourself:** Never ask the human for facts you can check in files, docs, tools, or the web. Put only genuine **decisions** to the user.
- **Keep it tight:** Cap each round at **3–5 high-leverage questions** and at most **3 rounds** unless the user explicitly asks to keep going.

## Round Format
Number each question, include a concrete recommendation, and word the question so a simple "yes" accepts your recommendation:

```text
Q1 - <Short decision title>: <Concise question with the real trade-off or options>
Recommendation: <Your recommended default and 1-line reason>

Q2 - <Short decision title>: <Concise question>
Recommendation: <Your recommended default and 1-line reason>
```

## Iteration & Stopping Rule
1. Present the current frontier in one round and wait for answers.
2. Update the design tree with the answers, recompute the next frontier, and ask only newly unblocked decisions.
3. Stop once the frontier is empty (or the round cap is reached), summarize the locked decisions in a short checklist, and wait for confirmation before executing irreversible or large build steps.

## Operator Takeaway
Open-ended "what do you think?" prompts produce vague essays. Forcing a 3-to-5 question frontier with an explicit default recommendation turns a 45-minute strategy debate into a 5-minute decision log.
