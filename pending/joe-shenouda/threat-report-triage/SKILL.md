---
name: threat-report-triage
description: Convert a supplied threat intelligence report into defensive actions, detection ideas, and relevant indicators.
category: osint-enrichment
---

# Threat Report Triage

## Scope & Safety Boundaries
Analyze report text supplied by the analyst; do not contact the source or fetch linked content. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Summarize claimed actors, targeting, techniques, and indicators with confidence labels.
2. Extract and defang indicators with `extract_iocs` and separate atomic IOCs from behavioral guidance.
3. Map behaviors to local detection coverage or visibility gaps using supplied inventories.
4. Return prioritized detection, hunting, and validation actions with source caveats.

## Output Contract
- Report summary with confidence and caveats.
- Defanged IOC and behavior list.
- Prioritized defensive action table.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
