---
name: model-eval-sla-router
description: "Choose, upgrade, or audit AI models for an agent workflow using task-matched benchmarks, hard SLA constraints, and a Primary plus Fallback routing spec."
---

# Model Eval & SLA Router

Choose, upgrade, or audit the model behind an agent or workflow. The output is a Primary plus Fallback routing spec that survives live benchmarks, hard SLA constraints, and a short smoke test.

Audience: Founder's Office, EIR, and AI Solutions Lead operators who own model choice for an internal workflow.

## Inputs
Collect these before scoring any model:
- Workflow name, input shape, and required output schema.
- Current Primary and Fallback, if any.
- Hard SLA: RPM, RPD, latency ceiling, cost cap, free-tier vs paid, and any promo expiry date.
- Live task-matched benchmark snapshot with date and source URL.
- Three to five representative cases, including one failure-prone case.

If the benchmark is generic chat quality and the task is document screening or extraction, stop and get a task-matched source.

## 5-Step Operator Workflow
1. **Freeze the job.** Write the task, input shape, output schema, and SLA in one block. Do not start with a favorite model.
2. **Pull live task-matched benchmarks.** Record model, score, date, and source. For document screening and extraction, use a decision or paper-screening index such as Artificial Analysis Decision Index or AA-Paperclip. Ignore unrelated leaderboards.
3. **Apply hard SLA gates.** Drop any model that misses RPM/RPD, latency, cost cap, or promo-expiry constraints. A high score cannot override a hard gate.
4. **Write Primary plus Fallback.** Primary is the highest task-matched model that clears every SLA gate. Fallback is the next model that still clears the gates if Primary rate-limits, times out, or loses the promo.
5. **Smoke-test before cutover.** Run 3 to 5 real cases through Primary and Fallback. Check schema validity, latency, and cost. Cut over only if Primary passes and Fallback can take the same cases.

## Copy-Pasteable Recipe
```text
Follow Model Eval & SLA Router.

Workflow: <name>
Task: <document screening | extraction | other>
Input shape: <pdf | json | transcript>
Output schema: <fields>
SLA:
- RPM / RPD:
- Latency ceiling:
- Cost cap:
- Free-tier or paid:
- Promo expiry:

Benchmark source and date:
Current route:

Return:
1. Frozen job and SLA
2. Benchmark table with date and source
3. Models dropped by each SLA gate
4. Primary + Fallback routing spec
5. 3-5 case smoke-test plan and pass/fail rule
Do not invent scores, prices, or limits. Mark missing data as not observed.
```

## Example Routing Table
Synthetic document-extraction workflow. Scores and limits below are illustrative, not live quotes.

| Role | Model | Task-matched score | p95 latency | RPM | Cost / 1k docs | Promo expiry | Gate |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Primary | Model North | 81 | 2.4s | 60 | $1.80 | none | Pass |
| Fallback | Model East | 76 | 1.9s | 120 | $0.90 | none | Pass |
| Dropped | Model West | 84 | 4.8s | 20 | $2.40 | 2027-01-15 | Fail: latency and RPM |
| Dropped | Model Free | 70 | 3.1s | 10 | $0.00 | 2027-01-07 | Fail: RPD and promo expiry |

Routing spec:
- Primary: Model North for extraction jobs under the 3.0s ceiling.
- Fallback: Model East on 429, timeout, or Primary outage.
- Recheck Model West only if latency and RPM change.
- Recheck Model Free only after the promo window and daily cap are rewritten.

## Quality Gates
- Every score has a source and a date.
- Every dropped model names the failed SLA gate.
- Primary and Fallback both clear the same hard constraints.
- Smoke test uses the real input shape, not a toy prompt.
- Missing price, limit, or promo date is written as not observed.

## Before vs. After
Before: "Switch to the top chat model. It is smarter."
After: a dated benchmark table, SLA drops, Primary plus Fallback, and a 4-case smoke test before cutover.

## Failure Modes
- Using a generic chat leaderboard for document extraction.
- Keeping a promo model as Primary after the expiry date.
- Naming a Fallback that fails the same rate limit as Primary.
- Cutting over with no smoke test on the real document set.
