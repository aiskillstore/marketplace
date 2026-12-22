---
name: false-positive-review
description: Read-only review of a suspected false positive by comparing alert logic, asset context, and local evidence before closure.
category: soc-triage
---

# False Positive Review

## Scope & Safety Boundaries
Decide whether an alert is benign without dismissing unexplained evidence or changing detection state. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Restate the alert predicate and the exact event fields that triggered it.
2. Compare the triggering event with nearby baseline activity using `summarize_log`.
3. Extract and defang any indicators with `extract_iocs`; identify which conditions are expected versus unexplained.
4. Classify as Benign, Benign with Tuning Opportunity, or Not Benign; list any detection tuning as a proposal only.

## Output Contract
- False-positive decision with rationale.
- Expected-versus-unexplained condition table.
- Optional tuning proposal for detection owners.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
