---
name: handoff-shift-notes
description: Create concise shift-handoff notes covering active incidents, pending actions, risks, and open questions.
category: reporting-exec
---

# Handoff Shift Notes

## Scope & Safety Boundaries
Summarize analyst-supplied shift state; do not assign work or change incident status. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. List active incidents with severity, status, owner, and last update time.
2. Capture completed actions, pending approvals, upcoming deadlines, and fragile monitoring.
3. Flag open questions and evidence still needed for the next shift.
4. End with prioritized first actions for the incoming analyst.

## Output Contract
- Shift snapshot by incident.
- Pending actions and approval queue.
- Prioritized first-hour handoff list.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
