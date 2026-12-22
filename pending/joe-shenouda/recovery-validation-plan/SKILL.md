---
name: recovery-validation-plan
description: Define evidence-based validation checks for restoring systems and identities safely after containment.
category: incident-response
---

# Recovery Validation Plan

## Scope & Safety Boundaries
Plan and assess recovery validation from supplied evidence; do not restore systems or declare recovery. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. List restored systems, identities, and data with recovery point and owner.
2. Define validation checks for integrity, persistence absence, logging health, and authentication controls.
3. Sequence checks from low-risk canary validation to broader service restoration.
4. Define rollback triggers and sign-off roles for each stage.

## Output Contract
- Recovery validation matrix.
- Canary-to-broad rollout sequence.
- Rollback criteria and sign-off list.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
