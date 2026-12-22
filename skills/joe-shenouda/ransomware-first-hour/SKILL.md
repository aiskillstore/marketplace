---
name: ransomware-first-hour
description: First-hour ransomware triage checklist focused on safety, scope, evidence, and approved containment decisions.
category: incident-response
---

# Ransomware First Hour

## Scope & Safety Boundaries
Support the first hour using supplied facts only; never negotiate, contact actors, or execute containment. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Record the first report, time discovered, affected hosts, and observed ransom or encryption evidence.
2. Identify spread indicators and prioritize scope checks for backups, domain controllers, and identity systems.
3. Extract defanged IOCs with `extract_iocs` and organize known events with `build_timeline`.
4. Present immediate decision points: isolation approval, backup protection, crisis bridge, and legal or privacy notification.

## Output Contract
- First-hour fact sheet and scope.
- Prioritized decision checklist with owners.
- Defanged indicators and timeline.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
