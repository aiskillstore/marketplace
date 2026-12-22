---
name: persistence-hunt
description: Hunt local evidence for persistence mechanisms across startup items, scheduled tasks, services, and account changes.
category: threat-hunting
---

# Persistence Hunt

## Scope & Safety Boundaries
Review analyst-supplied host artifacts read-only; never modify, delete, or execute discovered persistence. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Inventory persistence locations covered by supplied evidence and mark which locations are not covered.
2. Look for new or modified scheduled tasks, services, startup entries, WMI subscriptions, and SSH keys.
3. Correlate creation times with suspicious logon or process events using `build_timeline`.
4. Rank findings by confidence and recommend collection steps for missing artifacts.

## Output Contract
- Persistence location coverage table.
- Ranked findings with artifact paths and timestamps.
- Evidence collection requests for gaps.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
