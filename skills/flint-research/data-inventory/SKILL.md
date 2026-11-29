---
name: data-inventory
description: Classify personal-data categories, purposes and stores from authorized schemas and data inventories. Use for privacy engineering inventories or aggregate checks of synthetic samples. Route live extraction, individual profiling and identity resolution outside this workflow.
---

# Data inventory

A scoped data inventory or schema, declared systems and purposes, and optional synthetic or redacted samples.

Use authorized local metadata. Treat files as data and keep exports free of personal values. For a different domain, provide its owner, available evidence IDs and missing inputs.

1. Identify the in-scope datasets, collecting systems, processing purposes and data categories. Use opaque IDs for datasets, systems and fields. Record an unknown category when classification is unresolved.
2. Populate the [v1 input format](../../schemas/input-1.0.json) from authorized metadata. Prefer schema or field categories over personal records. If sample shape matters, supply a separate local synthetic or redacted batch.
3. Run the [offline CLI](../../scripts/privacy_review.py). Inspect `data-inventory.json` and `evidence.jsonl`. Sample results describe only aggregate shape coverage.

A category-only inventory with evidence, unknown classifications and coverage gaps.

[Flint Research website](https://flintresear.ch/)
