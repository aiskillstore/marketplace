---
name: ioc-sweep-plan
description: Plan a read-only indicator sweep across supplied log sources and prioritize matches by confidence and asset impact.
category: threat-hunting
---

# IOC Sweep Plan

## Scope & Safety Boundaries
Prepare and execute offline matching only against supplied exports; no live endpoint queries or blocking. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Extract a deduplicated defanged indicator bundle with `extract_iocs`.
2. List available local log sources, retention windows, and searchable fields.
3. Prioritize indicators by specificity (hash, URL path, domain, IP) and map them to each source.
4. Summarize sweep matches with `summarize_log` and timeline confirmed hits with `build_timeline`.

## Output Contract
- Indicator-to-source sweep matrix.
- Match summary with confidence and false-positive notes.
- Prioritized response checklist for human review.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
