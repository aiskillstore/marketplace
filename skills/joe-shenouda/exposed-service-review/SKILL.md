---
name: exposed-service-review
description: Assess supplied external attack-surface inventory for risky exposed services, weak ownership, and data gaps.
category: vuln-defense
---

# Exposed Service Review

## Scope & Safety Boundaries
Review analyst-supplied exposure records offline; never probe or scan internet hosts. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Normalize supplied records by host, IP, port, protocol, service, owner, and data source.
2. Flag high-risk exposures such as remote administration, databases, file shares, and outdated services.
3. Identify records with unknown ownership, stale scan dates, or conflicting sources.
4. Recommend validation and reduction actions for asset owners.

## Output Contract
- Exposure inventory table.
- High-risk and unowned service findings.
- Validation and remediation priorities.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
