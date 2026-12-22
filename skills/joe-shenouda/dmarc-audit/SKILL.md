---
name: dmarc-audit
description: Review supplied DMARC, SPF, and DKIM records for alignment gaps, policy weakness, and spoofing exposure.
category: email-defense
---

# DMARC Audit

## Scope & Safety Boundaries
Analyze analyst-supplied DNS TXT records and email samples; do not query DNS or modify zones. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Parse supplied DMARC tags (p, sp, pct, rua, ruf, adkim, aspf) and flag missing or weak values.
2. Evaluate SPF mechanisms, lookup count, and all qualifier against sending sources.
3. Check DKIM selector and alignment evidence from supplied samples with `triage_eml`.
4. Report spoofing exposure and a staged policy path (none to quarantine to reject) requiring domain-owner approval.

## Output Contract
- Record-by-record findings table.
- Spoofing exposure summary.
- Staged remediation proposal for domain owners.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
