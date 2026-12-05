---
name: igneos-infra-http-retry-policy
description: "Use this skill when you need to calculate bounded exponential retry delay for a supplied HTTP status and Retry-After seconds. Costs 0.003 USDC per call via x402."
---

# Infra Http Retry Policy

Use this paid Igneos Systems calculator with the input values required by the request. The results are deterministic calculations based on your data; the example is illustrative, not a live observation.

## Public API contract

GET https://igneos.systems/api/v1/infra/http-retry-policy.php

MCP tool: infra_http_retry_policy

Price: 0.003 USDC (3000 atomic units).

Example quote request:

```bash
curl -si "https://igneos.systems/api/v1/infra/http-retry-policy.php?status=429&attempt=3&baseSeconds=2&capSeconds=60&retryAfterSeconds=15"
```

Input schema:

```json
{"type": "object", "properties": {"status": {"type": "string"}, "attempt": {"type": "string", "default": "1"}, "baseSeconds": {"type": "string", "default": "2"}, "capSeconds": {"type": "string", "default": "60"}, "retryAfterSeconds": {"type": "string", "default": "0"}}, "required": ["status"], "additionalProperties": false}
```

Output schema:

```json
{"type": "object", "properties": {"retryableStatus": {"type": "boolean"}, "delaySeconds": {"type": "string"}, "exceedsConfiguredCap": {"type": "boolean"}}, "required": ["retryableStatus", "delaySeconds", "exceedsConfiguredCap"], "additionalProperties": false}
```

Illustrative example output (not a live observation):

```json
{"retryableStatus": true, "delaySeconds": "15", "exceedsConfiguredCap": false}
```

## Execute with x402

1. Send the example request or its equivalent without payment. Expect HTTP 402 and read the `PAYMENT-REQUIRED` header.
2. Use an x402 V2 wallet/client on an offered network with native USDC. Check the exact asset, recipient, amount, expiry, resource and your approved spending limit.
3. Sign the payment authorization with that client and repeat the identical request with `PAYMENT-SIGNATURE`. For a client using the legacy protocol, follow the live quote's `X-PAYMENT` instructions rather than assuming interchangeability.
4. On successful delivery, retain the `PAYMENT-RESPONSE` receipt. Do not create another payment when the result of an earlier attempt is uncertain.
5. For MCP, connect to https://igneos.systems/mcp.php and use the documented tool name. Follow the x402 payment-required result, retry using the supported payment metadata, and save the receipt.

Reference: https://igneos.systems/openapi.json
