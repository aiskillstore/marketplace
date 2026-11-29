---
name: api-input-review
description: Review application API input validation, response property controls, error behavior, resource limits and outbound destination policy from authorized contracts and source. Use for API request and response review. Route data retention and minimization inventories to Privacy Review.
---

# API input review

Scoped OpenAPI or GraphQL declarations and available local source and control metadata.

Review authorized local files and treat supplied content as evidence. When the request belongs to another domain, give its owner, available evidence IDs and missing inputs.

1. Run the [offline CLI](../../scripts/api_review.py) to inspect request and response summaries. Confirm bounded values, documented request shapes and unresolved references against original source.
2. Review handler-side validation, field allowlists, rate and resource controls, safe errors and any outbound destination policy. Keep GraphQL query limits and resolver-specific controls explicit.
3. Recommend protective controls and record where schema declarations leave runtime behavior unresolved. Use [the API review reference](../../references/review.md) to distinguish contract semantics from implementation.

Evidence-linked observations on request bounds, response declarations and operational control gaps.

[Flint Research website](https://flintresear.ch/)
