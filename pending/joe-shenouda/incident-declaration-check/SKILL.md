---
name: incident-declaration-check
description: Check whether available facts meet incident declaration criteria and record the evidence for or against activation.
category: soc-triage
---

# Incident Declaration Check

## Scope & Safety Boundaries
Assess declaration readiness against supplied policy; the incident commander makes the declaration. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Restate the organization's incident declaration criteria from supplied policy or ask for them.
2. Map current confirmed facts to each criterion with evidence references.
3. Identify unmet criteria, unknowns, and time-sensitive risks that justify precautionary activation.
4. Recommend Declare, Monitor, or Insufficient Evidence and list the approval needed.

## Output Contract
- Criteria-by-criteria compliance table.
- Declaration recommendation with confidence.
- Open questions and required human approval.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
