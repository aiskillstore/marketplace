---
name: escalation-brief
description: Concise escalation brief that packages scope, evidence, impact, and explicit asks for the next-tier analyst or commander.
category: soc-triage
---

# Escalation Brief

## Scope & Safety Boundaries
Prepare a handoff for escalation without contacting anyone or taking response actions. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Capture the decision needed, escalation deadline, and why the current tier cannot resolve it.
2. Summarize confirmed scope, affected identities or assets, and business impact.
3. Attach defanged IOCs and the strongest evidence references; separate facts from hypotheses.
4. List the specific asks for the receiving team and any pending human approvals.

## Output Contract
- One-paragraph situation statement.
- Confirmed facts, open questions, and evidence references.
- Numbered asks and approval requests for the receiver.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
