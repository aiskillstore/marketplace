---
name: igneos-documents-invoice-total-audit
description: "Use this skill when you need to reconcile extracted invoice totals before approving payment. Costs 0.005 USDC per call via x402."
---

# Documents Invoice Total Audit

Use this paid Igneos Systems calculator with the input values required by the request. The results are deterministic calculations based on your data; the example is illustrative, not a live observation.

## Public API contract

GET https://igneos.systems/api/v1/documents/invoice-total-audit.php

MCP tool: documents_invoice_total_audit

Price: 0.005 USDC (5000 atomic units).

Example quote request:

```bash
curl -si "https://igneos.systems/api/v1/documents/invoice-total-audit.php?subtotal=100&tax=8&shipping=5&discount=10&statedTotal=103&tolerance=0.01"
```

Input schema:

```json
{"type": "object", "properties": {"subtotal": {"type": "string"}, "tax": {"type": "string"}, "shipping": {"type": "string"}, "discount": {"type": "string"}, "statedTotal": {"type": "string"}, "tolerance": {"type": "string", "default": "0.01"}}, "required": ["subtotal", "tax", "shipping", "discount", "statedTotal"], "additionalProperties": false}
```

Output schema:

```json
{"type": "object", "properties": {"expectedTotal": {"type": "string"}, "difference": {"type": "string"}, "matches": {"type": "boolean"}}, "required": ["expectedTotal", "difference", "matches"], "additionalProperties": false}
```

Illustrative example output (not a live observation):

```json
{"expectedTotal": "103", "difference": "0", "matches": true}
```

## Execute with x402

1. Send the example request or its equivalent without payment. Expect HTTP 402 and read the `PAYMENT-REQUIRED` header.
2. Use an x402 V2 wallet/client on an offered network with native USDC. Check the exact asset, recipient, amount, expiry, resource and your approved spending limit.
3. Sign the payment authorization with that client and repeat the identical request with `PAYMENT-SIGNATURE`. For a client using the legacy protocol, follow the live quote's `X-PAYMENT` instructions rather than assuming interchangeability.
4. On successful delivery, retain the `PAYMENT-RESPONSE` receipt. Do not create another payment when the result of an earlier attempt is uncertain.
5. For MCP, connect to https://igneos.systems/mcp.php and use the documented tool name. Follow the x402 payment-required result, retry using the supported payment metadata, and save the receipt.

Reference: https://igneos.systems/openapi.json
