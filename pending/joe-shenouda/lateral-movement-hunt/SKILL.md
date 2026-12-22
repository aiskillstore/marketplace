---
name: lateral-movement-hunt
description: Hunt for lateral movement using remote logon, admin share, remote execution, and credential reuse evidence.
category: threat-hunting
---

# Lateral Movement Hunt

## Scope & Safety Boundaries
Analyze exported endpoint and identity telemetry offline; do not isolate hosts or revoke credentials. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Map source-to-destination authentications and identify unusual internal pivots.
2. Look for remote execution indicators, admin share access, service creation, and credential reuse.
3. Use `summarize_log` and `build_timeline` to cluster events by host and account.
4. Separate confirmed movement from legitimate administration using supplied change records.

## Output Contract
- Source-destination movement graph in table form.
- Suspicious hop timeline with confidence.
- Host and identity containment options for approval.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
