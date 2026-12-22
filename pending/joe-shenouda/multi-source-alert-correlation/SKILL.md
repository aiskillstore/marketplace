---
name: multi-source-alert-correlation
description: Correlate related alerts across local sources by shared entities and time windows to distinguish one incident from separate events.
category: soc-triage
---

# Multi-Source Alert Correlation

## Scope & Safety Boundaries
Group alerts that share infrastructure, identities, or behavior; do not merge unrelated activity without evidence. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Extract normalized entities from each alert with `extract_iocs` and analyst-supplied fields.
2. Compare shared entities and event timing; use `summarize_log` for source-level baselines.
3. Score linkage as Strong, Weak, or None and explain the shared evidence.
4. Use `build_timeline` on the correlated events and propose incident grouping for analyst confirmation.

## Output Contract
- Correlation matrix of alerts and shared entities.
- Linked clusters with Strong, Weak, or None rationale.
- Combined UTC timeline for confirmed clusters.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
