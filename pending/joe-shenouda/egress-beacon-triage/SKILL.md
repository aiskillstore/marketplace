---
name: egress-beacon-triage
description: Evaluate suspected command-and-control beaconing from local proxy or flow logs using interval and volume patterns.
category: threat-hunting
---

# Egress Beacon Triage

## Scope & Safety Boundaries
Assess exported network metadata for beacon-like regularity without contacting destinations or blocking traffic. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Extract external destinations with `extract_iocs` and summarize flow logs with `summarize_log`.
2. Look for repeated connections with low jitter, stable byte counts, or periodic intervals.
3. Separate likely business services from unexplained destinations using supplied allowlists.
4. Timeline the strongest candidates with `build_timeline` and recommend validation steps for network owners.

## Output Contract
- Beacon candidate table with interval and volume evidence.
- Defanged destination list.
- Validation and blocking proposals for human approval.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
