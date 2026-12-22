---
name: attachment-triage
description: Offline attachment risk review using filename, type, size, hash, and structural clues without opening or executing files.
category: email-defense
---

# Attachment Triage

## Scope & Safety Boundaries
Assess attachments through metadata and hashes only; never detonate, extract, or execute payloads. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Inventory each attachment's filename, declared content type, size, and SHA-256 from `triage_eml` output.
2. Flag executable, script, shortcut, macro-enabled, container, and archive types for escalation.
3. Compare hashes with analyst-supplied allowlists or prior-case records.
4. Note password-protected or double-extension indicators and recommend safe follow-up by an authorized sandbox owner.

## Output Contract
- Attachment inventory with hashes.
- Risk classification per attachment.
- Recommended human-approved follow-up.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
