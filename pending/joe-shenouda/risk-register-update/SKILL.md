---
name: risk-register-update
description: Draft risk register updates with cause, impact, likelihood, controls, owner, and review date from supplied findings.
category: reporting-exec
---

# Risk Register Update

## Scope & Safety Boundaries
Propose register entries from supplied evidence; do not accept, close, or score risk on behalf of owners. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Extract the risk statement, affected assets, and potential business impact.
2. Assess likelihood and impact using the organization's supplied scale and note assumptions.
3. Document existing controls, control gaps, and proposed treatment options.
4. Propose owner, target date, residual risk, and review cadence for risk-owner approval.

## Output Contract
- Draft risk register rows.
- Scoring rationale and assumptions.
- Treatment and review proposal.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
