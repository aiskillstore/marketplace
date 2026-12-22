---
name: patch-verification
description: Verify whether supplied patch evidence proves remediation across affected assets and identify unverified gaps.
category: vuln-defense
---

# Patch Verification

## Scope & Safety Boundaries
Evaluate patch and version evidence only; do not deploy patches or query live endpoints. Work strictly read-only and offline; never execute untrusted artifacts, modify hosts, or contact external infrastructure without explicit human approval.

## Workflow
1. Extract expected fixed versions or patch identifiers from supplied vendor guidance.
2. Compare supplied per-asset version, build, or patch evidence against the fixed baseline.
3. Classify each asset as Verified, Unverified, or Vulnerable with evidence references.
4. List retest and exception steps for unverified or vulnerable assets.

## Output Contract
- Per-asset verification table.
- Evidence gaps and retest list.
- Exception candidates for risk owners.

## Human Approval Gate
Any containment, eradication, blocking, account action, notification, or external communication requires explicit analyst or incident commander approval.
