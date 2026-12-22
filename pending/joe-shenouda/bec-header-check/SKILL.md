---
name: bec-header-check
description: Business email compromise header review focused on sender alignment, reply-to divergence, and display-name deception.
category: email-defense
---

# BEC Header Check

## Scope & Safety Boundaries
Assess header-level BEC indicators in a supplied email export; do not open URLs or attachments. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Compare From, Reply-To, Return-Path, and envelope sender domains for alignment.
2. Inspect display names for impersonation of executives, vendors, or finance staff.
3. Run `triage_eml` to confirm auth results and extract defanged indicators.
4. Classify header evidence as Benign, Suspicious, or High Risk and list verification steps for the recipient.

## Output Contract
- Header alignment table.
- BEC signal list with severity and rationale.
- Out-of-band verification guidance with no live links.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
