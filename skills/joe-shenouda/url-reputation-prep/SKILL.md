---
name: url-reputation-prep
description: Prepare defanged URL evidence and a consistent offline checklist for an authorized reputation review without fetching links.
category: email-defense
---

# URL Reputation Prep

## Scope & Safety Boundaries
Normalize and package URLs for approved reputation checks; never browse, resolve, or fetch them. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Extract URLs from supplied email or log text with `extract_iocs` and keep them defanged by default.
2. Group URLs by host, path pattern, and observed context such as sender or recipient.
3. Note suspicious traits from the raw string only: punycode, embedded credentials, unusual ports, or redirect parameters.
4. Produce a deduplicated prioritization list for an authorized analyst to check in an approved tool.

## Output Contract
- Defanged deduplicated URL list.
- Context and suspicious-trait notes.
- Prioritized review queue with no network activity.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
