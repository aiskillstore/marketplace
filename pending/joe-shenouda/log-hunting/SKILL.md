---
name: log-hunting
description: Read-only hunting workflow across local JSONL and text logs to identify anomalous actors, error spikes, and network indicators.
category: threat-hunting
---

# Log Hunting

## Scope & Safety Boundaries
Hunt through analyst-supplied local logs without changing collection, querying live systems, or executing response actions. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Run `summarize_log` to inspect time bounds, severity counts, and top actors/sources.
2. Pivot on unexpected accounts, off-hours spikes, or external indicators extracted via `extract_iocs`.
3. Correlate high-signal events via `build_timeline` and note missing log coverage.
4. State a hunt hypothesis, findings with confidence, and follow-up data needed.

## Output Contract
- Hunt hypothesis and scope.
- Anomalies with supporting events and defanged IOCs.
- Coverage gaps and next collection steps.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
