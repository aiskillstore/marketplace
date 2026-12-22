---
name: alert-dedup
description: Design and verify alert deduplication logic using event entities, time windows, and escalation-safe grouping rules.
category: detection-engineering
---

# Alert Dedup

## Scope & Safety Boundaries
Analyze supplied alert samples and propose dedup logic; never merge or close production alerts. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Identify stable entity keys and noisy fields from supplied alert examples.
2. Group near-duplicate alerts within a proposed time window and inspect false merges.
3. Define escalation exceptions so severity changes or new entities always break a group.
4. Estimate volume reduction and list validation cases before implementation.

## Output Contract
- Proposed dedup keys and window.
- False-merge and escalation-exception analysis.
- Validation case list for rule owners.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
