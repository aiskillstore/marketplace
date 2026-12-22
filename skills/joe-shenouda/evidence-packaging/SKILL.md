---
name: evidence-packaging
description: Assemble a portable evidence package with hashes, source notes, defanged indicators, and clear handling labels.
category: osint-enrichment
---

# Evidence Packaging

## Scope & Safety Boundaries
Organize supplied evidence descriptions and artifacts read-only; do not alter originals or upload data. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Inventory included files, source, collection time, owner, and SHA-256 hash.
2. Attach defanged IOC output and relevant timeline excerpts with references.
3. Label sensitivity, sharing restrictions, and unresolved gaps.
4. Produce a manifest and reviewer index without modifying source evidence.

## Output Contract
- Evidence manifest with hashes.
- Defanged indicator and timeline appendix.
- Handling and sensitivity labels.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
