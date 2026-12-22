---
name: sigma-rule-drafting
description: Draft vendor-neutral Sigma-style detection logic with clear metadata, ATT&CK mapping, and test guidance.
category: detection-engineering
---

# Sigma Rule Drafting

## Scope & Safety Boundaries
Draft detection text for review only; do not deploy rules or test against live telemetry. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Clarify behavior to detect, data source, required fields, and known benign activity.
2. Draft rule metadata and logic using the analyst's requested Sigma version and conventions.
3. Add ATT&CK mapping, false-positive notes, and at least two positive and two negative test cases.
4. Validate field names against supplied schemas and flag assumptions.

## Output Contract
- Draft Sigma rule.
- Metadata, mapping, and assumption list.
- Positive and negative test cases.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
