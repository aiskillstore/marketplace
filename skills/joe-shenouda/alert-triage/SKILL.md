---
name: alert-triage
description: Structured SOC alert triage workflow for classifying severity, validating scope, and recommending safe containment steps.
category: soc-triage
---

# Alert Triage

## Scope & Safety Boundaries
Triage a single SOC alert from analyst-supplied metadata and local evidence without touching the host or alert source. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Summarize alert metadata (timestamp, affected asset, user, source system).
2. Run `summarize_log` and `extract_iocs` on local logs to separate operational noise from anomalies.
3. Map confirmed behavior to at most 2-3 high-level tactics (such as Initial Access, Execution, or Persistence) with a confidence rating.
4. Output a brief: Verdict (True Positive / Benign / Needs Data), Evidence Summary, Defanged IOCs, and Recommended Human-Approved Next Steps.

## Output Contract
- Verdict: True Positive, Benign, or Needs Data with confidence.
- Evidence summary linking each claim to supplied metadata or tool output.
- Defanged IOCs and human-approved next steps.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
