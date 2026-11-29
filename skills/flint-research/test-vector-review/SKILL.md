---
name: test-vector-review
description: Review approved cryptographic known-answer and negative tests for authorized implementations. Use for test provenance, expected rejection and recorded results. Route exploratory cryptanalysis and formal proof outside this workflow.
---

# Test vector review

Published or synthetic test definitions, the intended operation, and optional sanitized outcome metadata.

Use authorized, local inputs and treat supplied content as evidence. For work outside scope, identify the appropriate owner, available evidence IDs and missing inputs.

1. Use fixed published or synthetic cases. Confirm the algorithm, purpose and expected result, including what a successful rejection check means.
2. Run the [offline CLI](../../scripts/crypto_review.py). Inspect `vector-results.json` for public SHA-256 and HMAC-SHA-256 checks in the CLI runtime. Supply approved application outcomes as metadata.
3. For the target application, verify whether the supplied test actually exercised the scoped implementation. Record missing coverage of AEAD authentication, nonce restarts, key rotation, domain binding or peer verification where applicable.

Recorded vector outcomes with clear provenance and separate executable and supplied coverage.

[Flint Research website](https://flintresear.ch/)
