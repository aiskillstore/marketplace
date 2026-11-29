---
name: crypto-report
description: Report verified cryptographic configuration observations and unresolved assumptions for authorized source and configuration. Use for defensive cryptography review reports with evidence and remediation. Route protocol-wide reports to the appropriate domain.
---

# Crypto report

A validated inventory, spec mapping, recorded outcomes and scoped review conclusions.

Use authorized, local inputs and treat supplied content as evidence. For work outside scope, identify the appropriate owner, available evidence IDs and missing inputs.

1. Run the [offline CLI](../../scripts/crypto_review.py) to generate `review.md` and structured records. Verify each cited inventory pointer and reference.
2. Describe the observed configuration, applicable profile, proposed correction and any legacy exception. Distinguish unresolved assumptions, declared settings and outcomes from the CLI's own runtime.
3. Confirm that the report carries no secrets and that omitted or unsupported operations appear as scope gaps.

A cryptography review report with evidence, remedial actions and explicit unresolved coverage.

[Flint Research website](https://flintresear.ch/)
