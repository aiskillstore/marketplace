---
name: containment-checklist
description: Build a prioritized, reversible containment checklist with dependencies and explicit approval gates for incident responders.
category: incident-response
---

# Containment Checklist

## Scope & Safety Boundaries
Propose containment actions only; never execute isolation, blocking, or credential changes. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. List affected assets, identities, and services from confirmed incident evidence.
2. Order candidate actions from least disruptive to most disruptive, noting reversibility and blast radius.
3. Identify dependencies such as business owners, legal hold, or evidence capture before action.
4. Assign an approval owner and verification step to every checklist item.

## Output Contract
- Prioritized containment checklist.
- Dependency and approval table.
- Verification criteria for each action.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
