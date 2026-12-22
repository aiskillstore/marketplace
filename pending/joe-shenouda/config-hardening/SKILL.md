---
name: config-hardening
description: Review supplied configuration exports against hardening baselines and propose prioritized, reversible changes.
category: vuln-defense
---

# Configuration Hardening

## Scope & Safety Boundaries
Assess configuration text only; do not apply settings or connect to systems. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Identify the system type, baseline source, and configuration scope.
2. Compare supplied settings against baseline requirements and mark pass, fail, or unknown.
3. Rank deviations by security impact, exploitability, and operational risk.
4. Draft reversible change proposals with validation and rollback notes.

## Output Contract
- Configuration compliance table.
- Risk-ranked deviations.
- Reversible change and rollback plan.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
