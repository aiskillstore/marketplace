---
name: api-design-review
description: "Reviews a new or changed API for naming, errors, versioning and backwards compatibility. Use before you publish a new public endpoint."
---

# API design review

Ask for any of these that are missing before you start: spec, existing api.

Review the API in {{spec}} from the point of view of a client developer. Check naming consistency, error format, pagination, idempotency of writes, and whether any change breaks existing clients of {{existing_api}}. Suggest concrete changes and an example request and response for each.

Point it at an existing endpoint as the house style, so suggestions match what clients already know.
