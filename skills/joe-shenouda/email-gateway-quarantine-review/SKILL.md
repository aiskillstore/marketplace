---
name: email-gateway-quarantine-review
description: Review email gateway quarantine decisions from exported metadata to recommend release, keep, or escalate.
category: email-defense
---

# Email Gateway Quarantine Review

## Scope & Safety Boundaries
Evaluate quarantined message metadata supplied by the analyst; do not release messages or change gateway policy. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Review quarantine reason, sender authentication, recipient group, and message volume.
2. Use `triage_eml` on exported `.eml` samples to collect hashes and defanged indicators.
3. Compare decisions across similar messages to spot false positives or campaign clustering.
4. Recommend Release, Keep Quarantined, or Escalate per message with confidence and required approver.

## Output Contract
- Per-message disposition table.
- Campaign clusters and false-positive candidates.
- Approval-ready release or escalation list.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
