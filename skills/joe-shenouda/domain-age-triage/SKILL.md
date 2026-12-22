---
name: domain-age-triage
description: Assess domain-age and registration red flags from analyst-supplied records without performing DNS or WHOIS lookups.
category: osint-enrichment
---

# Domain Age Triage

## Scope & Safety Boundaries
Evaluate domain registration evidence supplied by the analyst; never run live lookups. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Record creation date, registrar, registrant privacy, nameservers, and source timestamp from supplied records.
2. Compare domain age with email or log event dates and flag newly registered or recently transferred domains.
3. Check supplied hosting and nameserver overlaps with other indicators using `extract_iocs`.
4. Rate suspicion and state what current registration data would confirm or refute it.

## Output Contract
- Domain age and registration fact table.
- Suspicion rating with rationale.
- Verification requests for authorized collection.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
