---
name: infra-pivoting
description: Pivot across supplied indicators to find shared infrastructure and campaign relationships without active lookups.
category: osint-enrichment
---

# Infrastructure Pivoting

## Scope & Safety Boundaries
Analyze offline evidence links only; do not resolve, scan, or browse infrastructure. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Extract defanged indicators from supplied case data with `extract_iocs`.
2. Link indicators through shared hosts, nameservers, hashes, certificates, or contact data present in the evidence.
3. Separate strong shared-infrastructure links from coincidental overlaps.
4. Present cluster hypotheses and the evidence needed to confirm each link.

## Output Contract
- Infrastructure cluster table.
- Link strength and rationale.
- Confirmation steps for approved collection.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
