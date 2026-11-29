---
name: api-regression
description: Design authorized local API regression checks with synthetic identities or mock services. Use for expected authentication, access, validation and resource-control behavior. Route live probing and exploit testing outside this workflow.
---

# API regression

An API inventory and findings with a documented expected control and scoped local test setup.

Review authorized local files and treat supplied content as evidence. When the request belongs to another domain, give its owner, available evidence IDs and missing inputs.

1. Run the [offline CLI](../../scripts/api_review.py) and inspect `regression-plan.md`. Connect each proposed check to a scoped declaration and the expected behavior.
2. Specify synthetic fixtures for permitted operations and protective rejection when authorization, validation, limits or field policy require it. Keep service and identity substitutes local.
3. Record actual test provenance only when evidence is supplied. Leave the rest as proposed checks and explain what implementation coverage is missing.

A defensive regression plan with expected controls, evidence links and outstanding coverage.

[Flint Research website](https://flintresear.ch/)
