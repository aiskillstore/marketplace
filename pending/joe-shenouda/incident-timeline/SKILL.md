---
name: incident-timeline
description: Merge multiple local JSONL forensic exports into a chronological UTC incident timeline and executive brief.
category: incident-response
---

# Incident Timeline

## Scope & Safety Boundaries
Build an evidence-backed chronological account from local forensic exports without inventing missing events. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Pass verified local JSONL log files to `build_timeline` to render a UTC-sorted Markdown table.
2. Summarize three milestone phases: initial anomaly, scope of impact, and containment start.
3. Produce a concise executive brief separating confirmed evidence from open questions.
4. Note timestamp normalization assumptions, source gaps, and events omitted for invalid timestamps.

## Output Contract
- UTC-sorted Markdown timeline.
- Three-phase milestone summary.
- Executive brief with confirmed facts and open questions.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
