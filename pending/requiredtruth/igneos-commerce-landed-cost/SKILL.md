---
name: igneos-commerce-landed-cost
description: "Use this skill when you need to calculate landed procurement cost using supplied shipping and duty rate. Costs 0.005 USDC per call via x402."
---

# Commerce Landed Cost

Use this paid Igneos Systems calculator with the input values required by the request. The results are deterministic calculations based on your data; the example is illustrative, not a live observation.

## Public API contract

GET https://igneos.systems/api/v1/commerce/landed-cost.php

MCP tool: commerce_landed_cost

Price: 0.005 USDC (5000 atomic units).

Example quote request:

```bash
curl -si "https://igneos.systems/api/v1/commerce/landed-cost.php?unitCost=10&quantity=10&shippingTotal=20&dutyPct=5"
```

Input schema:

```json
{"type": "object", "properties": {"unitCost": {"type": "string"}, "quantity": {"type": "string"}, "shippingTotal": {"type": "string"}, "dutyPct": {"type": "string"}}, "required": ["unitCost", "quantity", "shippingTotal", "dutyPct"], "additionalProperties": false}
```

Output schema:

```json
{"type": "object", "properties": {"goodsCost": {"type": "string"}, "dutyAmount": {"type": "string"}, "totalLandedCost": {"type": "string"}, "landedCostPerUnit": {"type": "string"}}, "required": ["goodsCost", "dutyAmount", "totalLandedCost", "landedCostPerUnit"], "additionalProperties": false}
```

Illustrative example output (not a live observation):

```json
{"goodsCost": "100", "dutyAmount": "5", "totalLandedCost": "125", "landedCostPerUnit": "12.5"}
```

## Execute with x402

1. Send the example request or its equivalent without payment. Expect HTTP 402 and read the `PAYMENT-REQUIRED` header.
2. Use an x402 V2 wallet/client on an offered network with native USDC. Check the exact asset, recipient, amount, expiry, resource and your approved spending limit.
3. Sign the payment authorization with that client and repeat the identical request with `PAYMENT-SIGNATURE`. For a client using the legacy protocol, follow the live quote's `X-PAYMENT` instructions rather than assuming interchangeability.
4. On successful delivery, retain the `PAYMENT-RESPONSE` receipt. Do not create another payment when the result of an earlier attempt is uncertain.
5. For MCP, connect to https://igneos.systems/mcp.php and use the documented tool name. Follow the x402 payment-required result, retry using the supported payment metadata, and save the receipt.

Reference: https://igneos.systems/openapi.json
