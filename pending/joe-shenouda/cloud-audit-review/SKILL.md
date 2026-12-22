---
name: cloud-audit-review
description: Read-only cloud audit log review for privilege changes, key creation, logging gaps, and unusual control-plane activity.
category: threat-hunting
---

# Cloud Audit Review

## Scope & Safety Boundaries
Review exported cloud audit events offline; do not call cloud APIs or change IAM, logging, or resource state. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Normalize the export with `summarize_log` and identify principal, action, resource, and source IP fields.
2. Flag high-impact actions such as policy changes, credential creation, logging tampering, and mass deletions.
3. Compare principals and source IPs against expected patterns supplied by the analyst.
4. Build a UTC timeline with `build_timeline` and separate confirmed findings from unknowns.

## Output Contract
- High-impact action table.
- Principal and source anomalies with evidence.
- Cloud-owner validation checklist.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
