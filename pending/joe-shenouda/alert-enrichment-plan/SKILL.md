---
name: alert-enrichment-plan
description: Offline enrichment plan that lists local context and approved lookups needed to evaluate an alert without making network calls.
category: soc-triage
---

# Alert Enrichment Plan

## Scope & Safety Boundaries
Design an enrichment plan for an alert using only evidence already available; any external lookup must be executed later by an authorized analyst. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Identify the alert entities: hosts, users, IPs, domains, files, and cloud resources.
2. Map each entity to local evidence sources such as asset inventory, identity logs, EDR exports, or prior cases.
3. Use `extract_iocs` to produce a defanged indicator list and mark which items require approved external reputation checks.
4. Return a prioritized enrichment checklist with expected decision impact for each item.

## Output Contract
- Entity-to-source mapping table.
- Defanged indicators and offline-safe query notes.
- Prioritized enrichment checklist for an authorized analyst.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
