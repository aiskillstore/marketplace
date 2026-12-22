---
name: ioc-enrichment-prep
description: Prepare a normalized, defanged indicator package and offline enrichment checklist for authorized analysts.
category: osint-enrichment
---

# IOC Enrichment Prep

## Scope & Safety Boundaries
Package indicators for later approved review; do not query reputation services, WHOIS, DNS, or the web. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Extract indicators from supplied text with `extract_iocs` and keep output defanged.
2. Normalize type, value, first seen, source, and context for each indicator.
3. Deduplicate and prioritize by specificity and relevance to the case.
4. List enrichment questions for an authorized analyst and mark which require network access.

## Output Contract
- Defanged normalized indicator package.
- Priority and context table.
- Offline-safe enrichment checklist.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
