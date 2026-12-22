---
name: phishing-forensics
description: Offline .eml phishing header, authentication (SPF/DKIM/DMARC), attachment hash, and defanged URL triage workflow.
category: email-defense
---

# Phishing Forensics

## Scope & Safety Boundaries
Inspect suspicious email files without opening links or attachments and without modifying the original message. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Never open links or attachments. Inspect raw `.eml` files offline via `triage_eml`.
2. Run `triage_eml` to inspect From, Reply-To, Return-Path, Received hops, and SPF/DKIM/DMARC alignment.
3. Record attachment metadata and SHA-256 hashes without executing payloads.
4. Output Verdict (LOW / SUSPICIOUS / HIGH_RISK), header anomalies, defanged IOCs, and mailbox containment options.

## Output Contract
- Verdict with risk score and confidence.
- Header anomaly and attachment hash summary.
- Defanged IOCs and human-approved mailbox containment options.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
