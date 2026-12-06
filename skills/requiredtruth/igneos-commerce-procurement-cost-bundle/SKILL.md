---
name: igneos-commerce-procurement-cost-bundle
description: "Use this skill when you need to calculate invoice, landed cost and budget variance from supplied procurement facts. Costs 0.06 USDC per call via x402."
---

# Commerce Procurement Cost Bundle

Use this paid Igneos Systems calculator with the input values required by the request. The results are deterministic calculations based on your data; the example is illustrative, not a live observation.

## Public API contract

GET https://igneos.systems/api/v1/commerce/procurement-cost-bundle.php

MCP tool: commerce_procurement_cost_bundle

Price: 0.06 USDC (60000 atomic units).

Example quote request:

```bash
curl -si "https://igneos.systems/api/v1/commerce/procurement-cost-bundle.php?subtotal=100&discountPct=10&taxPct=10&shipping=10&unitCost=10&quantity=10&shippingTotal=20&dutyPct=5&budget=100&actual=125"
```

Input schema:

```json
{"type": "object", "properties": {"subtotal": {"type": "string"}, "discountPct": {"type": "string"}, "taxPct": {"type": "string"}, "shipping": {"type": "string"}, "unitCost": {"type": "string"}, "quantity": {"type": "string"}, "shippingTotal": {"type": "string"}, "dutyPct": {"type": "string"}, "budget": {"type": "string"}, "actual": {"type": "string"}}, "required": ["subtotal", "discountPct", "taxPct", "shipping", "unitCost", "quantity", "shippingTotal", "dutyPct", "budget", "actual"], "additionalProperties": false}
```

Output schema:

```json
{"type": "object", "properties": {"invoice_total": {"type": "object", "properties": {"discountAmount": {"type": "string"}, "taxableAmount": {"type": "string"}, "taxAmount": {"type": "string"}, "invoiceTotal": {"type": "string"}}, "required": ["discountAmount", "taxableAmount", "taxAmount", "invoiceTotal"], "additionalProperties": false}, "landed_cost": {"type": "object", "properties": {"goodsCost": {"type": "string"}, "dutyAmount": {"type": "string"}, "totalLandedCost": {"type": "string"}, "landedCostPerUnit": {"type": "string"}}, "required": ["goodsCost", "dutyAmount", "totalLandedCost", "landedCostPerUnit"], "additionalProperties": false}, "budget_variance": {"type": "object", "properties": {"difference": {"type": "string"}, "variancePct": {"type": "string"}, "overBudget": {"type": "boolean"}}, "required": ["difference", "variancePct", "overBudget"], "additionalProperties": false}}, "required": ["invoice_total", "landed_cost", "budget_variance"], "additionalProperties": false}
```

Illustrative example output (not a live observation):

```json
{"invoice_total": {"discountAmount": "10", "taxableAmount": "100", "taxAmount": "10", "invoiceTotal": "110"}, "landed_cost": {"goodsCost": "100", "dutyAmount": "5", "totalLandedCost": "125", "landedCostPerUnit": "12.5"}, "budget_variance": {"difference": "25", "variancePct": "25", "overBudget": true}}
```

## Execute with x402

1. Send the example request or its equivalent without payment. Expect HTTP 402 and read the `PAYMENT-REQUIRED` header.
2. Use an x402 V2 wallet/client on an offered network with native USDC. Check the exact asset, recipient, amount, expiry, resource and your approved spending limit.
3. Sign the payment authorization with that client and repeat the identical request with `PAYMENT-SIGNATURE`. For a client using the legacy protocol, follow the live quote's `X-PAYMENT` instructions rather than assuming interchangeability.
4. On successful delivery, retain the `PAYMENT-RESPONSE` receipt. Do not create another payment when the result of an earlier attempt is uncertain.
5. For MCP, connect to https://igneos.systems/mcp.php and use the documented tool name. Follow the x402 payment-required result, retry using the supported payment metadata, and save the receipt.

Reference: https://igneos.systems/openapi.json
