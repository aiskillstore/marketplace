---
name: evidence-preservation-plan
description: Plan evidence preservation with source, owner, integrity method, retention, and chain-of-custody fields.
category: incident-response
---

# Evidence Preservation Plan

## Scope & Safety Boundaries
Plan preservation steps only; do not collect, delete, or modify evidence or bypass legal holds. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Inventory evidence sources, systems, time ranges, and sensitivity classifications.
2. For each source, specify least-invasive collection method, hashing approach, and storage owner.
3. Record chain-of-custody fields and dependencies on legal or privacy approval.
4. Flag volatile evidence that must be prioritized and evidence that must not be altered.

## Output Contract
- Evidence inventory and priority table.
- Integrity and custody field plan.
- Approval and handling constraints.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
