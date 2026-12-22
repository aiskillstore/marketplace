---
name: analyst-queue-triage
description: Triage an analyst queue by prioritizing alerts using severity, age, asset exposure, and duplication while keeping decisions explainable.
category: soc-triage
---

# Analyst Queue Triage

## Scope & Safety Boundaries
Order a queue of alerts for human review; do not auto-close, suppress, or assign work without approval. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Normalize queue items into alert ID, age, severity, asset exposure, and current owner.
2. Group probable duplicates and flag items with imminent impact such as privileged access or internet-facing assets.
3. Rank items with a short rationale and identify which need fresh evidence before triage.
4. Return the ordered queue and suggested time boxes for each item.

## Output Contract
- Ranked queue with one-line justification per alert.
- Duplicate groups and missing-evidence flags.
- Suggested review time boxes.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
