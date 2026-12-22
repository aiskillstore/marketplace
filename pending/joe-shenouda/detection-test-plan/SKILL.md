---
name: detection-test-plan
description: Create a safe detection validation plan with synthetic or historical test cases and explicit success criteria.
category: detection-engineering
---

# Detection Test Plan

## Scope & Safety Boundaries
Plan tests using supplied historical data or approved non-destructive simulations; never run offensive tooling. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. State the detection hypothesis, required data, and expected alert behavior.
2. Define positive, negative, boundary, and evasion test cases.
3. Specify safe execution method using historical replay or approved synthetic events.
4. Record pass/fail criteria, telemetry checks, and cleanup or documentation needs.

## Output Contract
- Detection test matrix.
- Success and failure criteria.
- Safe execution and evidence-capture notes.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
