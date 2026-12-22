---
name: auth-anomaly-hunt
description: Hunt authentication logs for impossible travel, spray patterns, MFA anomalies, and unusual service-account activity.
category: threat-hunting
---

# Auth Anomaly Hunt

## Scope & Safety Boundaries
Analyze exported authentication events offline; do not lock accounts, reset sessions, or change identity policy. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Summarize the authentication dataset with `summarize_log` and confirm time bounds and identity fields.
2. Evaluate failed-to-success sequences, source diversity, MFA outcomes, and off-hours access.
3. Compare service accounts against expected source and schedule patterns.
4. Build a UTC timeline with `build_timeline` for suspicious identities and rate each finding.

## Output Contract
- Identity risk table with evidence references.
- Suspicious sequences and confidence ratings.
- Containment options for identity owners to approve.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
