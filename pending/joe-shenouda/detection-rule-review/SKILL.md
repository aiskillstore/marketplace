---
name: detection-rule-review
description: Review a detection rule for logic quality, false-positive risk, performance, and clear documentation before deployment.
category: detection-engineering
---

# Detection Rule Review

## Scope & Safety Boundaries
Critique supplied detection rules; do not deploy, edit production rules, or query live data. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Restate rule intent, data source, required fields, and expected adversary behavior.
2. Check logic for overly broad conditions, missing exclusions, brittle fields, and easy evasion.
3. Assess likely false positives and suggest test cases, including negative cases.
4. Return review verdict, findings by severity, and a deployment readiness checklist.

## Output Contract
- Rule intent and logic summary.
- Findings ranked by severity.
- Positive and negative test-case list.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
