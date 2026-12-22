---
name: noise-tuning
description: Reduce alert noise by analyzing supplied alert volumes and proposing evidence-based tuning with measured tradeoffs.
category: detection-engineering
---

# Noise Tuning

## Scope & Safety Boundaries
Recommend tuning changes only; never suppress rules or close alerts. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Quantify alert volume by rule, actor, asset group, and disposition from supplied metrics.
2. Identify dominant benign patterns while checking for true positives hidden in the noise.
3. Propose narrowly scoped tuning options with expected volume reduction and detection tradeoff.
4. Define monitoring metrics and rollback criteria for each proposal.

## Output Contract
- Noise driver breakdown.
- Ranked tuning proposals with tradeoffs.
- Monitoring and rollback plan.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
