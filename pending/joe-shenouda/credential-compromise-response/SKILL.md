---
name: credential-compromise-response
description: Read-only response workflow for suspected credential compromise covering scope, session risk, and reset planning.
category: incident-response
---

# Credential Compromise Response

## Scope & Safety Boundaries
Assess identity compromise from supplied logs; do not disable accounts or revoke sessions. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Identify the credential, authentication history, MFA status, and privilege level.
2. Use `summarize_log` and `build_timeline` to establish misuse window and accessed resources.
3. List active sessions, tokens, keys, and dependent services at risk.
4. Propose reset and revocation sequence with business-impact notes and approval owners.

## Output Contract
- Compromised identity assessment.
- Misuse timeline and accessed-resource list.
- Approval-ready reset and revocation plan.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
