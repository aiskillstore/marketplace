---
name: process-lineage-review
description: Review process ancestry and command-line evidence for suspicious execution chains without running any command.
category: threat-hunting
---

# Process Lineage Review

## Scope & Safety Boundaries
Inspect exported process telemetry only; never execute, replay, or alter commands. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Reconstruct parent-child process trees from exported events and note missing parents.
2. Flag suspicious lineage traits such as office or browser spawning shells, encoded commands, and LOLBin abuse.
3. Extract and defang network and file indicators with `extract_iocs`.
4. Timeline the strongest chains with `build_timeline` and rate confidence.

## Output Contract
- Annotated process trees.
- Suspicious execution chains with defanged indicators.
- Follow-up collection and detection ideas.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
