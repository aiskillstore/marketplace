---
name: root-cause-brief
description: Structured root-cause brief separating trigger, contributing conditions, detection gaps, and corrective actions.
category: incident-response
---

# Root Cause Brief

## Scope & Safety Boundaries
Synthesize root-cause analysis from supplied evidence without blaming individuals or inventing facts. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Build a factual UTC sequence from supplied evidence and validate with `build_timeline`.
2. Separate immediate trigger, enabling conditions, and detection or response gaps.
3. For each causal claim, cite evidence and assign confidence; label hypotheses explicitly.
4. Propose corrective actions with owners and validation criteria.

## Output Contract
- Causal chain with evidence and confidence.
- Contributing factors separate from trigger.
- Corrective action table with owners.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
