---
name: sbom-risk-review
description: Review a supplied SBOM for risky components, abandoned packages, known-vulnerability exposure, and dependency concentration.
category: vuln-defense
---

# SBOM Risk Review

## Scope & Safety Boundaries
Analyze analyst-supplied SBOM content offline; do not query package registries or vulnerability feeds. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Parse supplied SBOM components, versions, licenses, and dependency relationships.
2. Flag components matching supplied vulnerability advisories, end-of-life lists, or policy denylists.
3. Highlight direct versus transitive exposure and dependency concentration.
4. Return prioritized review findings with missing-data notes.

## Output Contract
- Component risk summary.
- Policy and advisory match list.
- Prioritized follow-up for product owners.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
