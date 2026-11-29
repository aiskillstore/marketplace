---
name: api-authz-review
description: Review expected API caller identity, operation privileges, object ownership, tenant scope and property authorization against authorized policies and handler source. Use for application API authorization. Route cloud IAM and agent tool authority to their own audits.
---

# API authz review

An API inventory, authorized handler or middleware source, and documented caller, role and object policy.

Review authorized local files and treat supplied content as evidence. When the request belongs to another domain, give its owner, available evidence IDs and missing inputs.

1. Use api-inventory to establish exact operation identities and documented schemes. Identify which operations are public, authenticated or privileged, and where object or property scoping applies.
2. Read authorized handlers and middleware to populate the [control metadata](../../schemas/input-1.0.json). Record unknowns and cite exact file hashes and spans where available. Contract declarations and supplied control assertions need separate verification.
3. Run the [offline CLI](../../scripts/api_review.py) and review `authz-matrix.json` and `findings.json`. Resolve contradictions and mark anything that lacks source or runtime evidence.

An authorization matrix with cited discrepancies and unverified enforcement.

[Flint Research website](https://flintresear.ch/)
