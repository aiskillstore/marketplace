---
name: severity-scoring
description: Transparent severity scoring for an incident using asset criticality, data sensitivity, spread, and confidence.
category: soc-triage
---

# Severity Scoring

## Scope & Safety Boundaries
Produce a defensible severity recommendation from analyst-supplied facts; do not declare or downgrade an incident. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. List known impact factors: asset criticality, identity privilege, data sensitivity, blast radius, and active attacker presence.
2. Rate confidence for each factor and separate facts from assumptions.
3. Apply the organization's severity matrix when supplied; otherwise show a transparent 1-5 scoring rationale.
4. Recommend a severity and note what evidence would raise or lower it.

## Output Contract
- Factor-by-factor scoring table.
- Recommended severity with confidence and rationale.
- Evidence gaps that could change severity.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
