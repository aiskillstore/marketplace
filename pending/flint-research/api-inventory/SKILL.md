---
name: api-inventory
description: Inventory authorized application API routes, methods, request and response declarations and documented authentication. Use for local OpenAPI or GraphQL exports and source registration review. Route privacy inventories and cloud IAM to their own review workflows.
---

# API inventory

A scoped OpenAPI JSON file or GraphQL introspection export and optional authorized route source.

Review authorized local files and treat supplied content as evidence. When the request belongs to another domain, give its owner, available evidence IDs and missing inputs.

1. Identify the contract source, scope and API version. Use explicitly supplied local files. Record which gateways, adapters, callbacks and resolver paths are outside scope.
2. Run the [offline CLI](../../scripts/api_review.py) and inspect `endpoints.json`. Confirm the effective root or operation authentication declaration, request and response schema summaries, and source registrations.
3. Verify missing or unmatched routes against the scoped implementation and deployment documentation. Record dynamic routing or uninspected resolver behavior as a gap.

A source-linked endpoint inventory with declarations, unresolved references and coverage gaps.

[Flint Research website](https://flintresear.ch/)
