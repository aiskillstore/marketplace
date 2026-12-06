---
name: igneos-finance-payment-reconciliation
description: "Use this skill when you need to compare expected and received payment amounts using an explicit tolerance. Costs 0.005 USDC per call via x402."
---

# Finance Payment Reconciliation

Use this paid Igneos Systems calculator with the input values required by the request. The results are deterministic calculations based on your data; the example is illustrative, not a live observation.

## Public API contract

GET https://igneos.systems/api/v1/finance/payment-reconciliation.php

MCP tool: finance_payment_reconciliation

Price: 0.005 USDC (5000 atomic units).

Example quote request:

```bash
curl -si "https://igneos.systems/api/v1/finance/payment-reconciliation.php?expected=100&received=99&tolerance=0.5"
```

Input schema:

```json
{"type": "object", "properties": {"expected": {"type": "string"}, "received": {"type": "string"}, "tolerance": {"type": "string"}}, "required": ["expected", "received", "tolerance"], "additionalProperties": false}
```

Output schema:

```json
{"type": "object", "properties": {"difference": {"type": "string"}, "withinTolerance": {"type": "boolean"}, "status": {"type": "string"}}, "required": ["difference", "withinTolerance", "status"], "additionalProperties": false}
```

Illustrative example output (not a live observation):

```json
{"difference": "-1", "withinTolerance": false, "status": "underpaid"}
```

## Execute with x402

1. Send the example request or its equivalent without payment. Expect HTTP 402 and read the `PAYMENT-REQUIRED` header.
2. Use an x402 V2 wallet/client on an offered network with native USDC. Check the exact asset, recipient, amount, expiry, resource and your approved spending limit.
3. Sign the payment authorization with that client and repeat the identical request with `PAYMENT-SIGNATURE`. For a client using the legacy protocol, follow the live quote's `X-PAYMENT` instructions rather than assuming interchangeability.
4. On successful delivery, retain the `PAYMENT-RESPONSE` receipt. Do not create another payment when the result of an earlier attempt is uncertain.
5. For MCP, connect to https://igneos.systems/mcp.php and use the documented tool name. Follow the x402 payment-required result, retry using the supported payment metadata, and save the receipt.

Reference: https://igneos.systems/openapi.json
