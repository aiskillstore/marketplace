---
name: coverage-gap-audit
description: Map supplied detections to a defensive framework and identify visibility gaps, overlaps, and priority fixes.
category: detection-engineering
---

# Coverage Gap Audit

## Scope & Safety Boundaries
Assess coverage from provided rule and log inventories; do not scan environments. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Inventory available log sources and detection rules from analyst-supplied files.
2. Map each rule to the relevant tactic, technique, and required telemetry.
3. Mark gaps where telemetry is missing versus where telemetry exists but detection is absent.
4. Prioritize gaps by threat relevance, feasibility, and expected detection value.

## Output Contract
- Coverage matrix.
- Telemetry versus detection gap split.
- Prioritized coverage roadmap.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
