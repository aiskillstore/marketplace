---
name: igneos-commerce-service-economics-bundle
description: "Use this skill when you need to calculate service availability budget, API unit economics and revenue concentration from supplied metrics. Costs 0.06 USDC per call via x402."
---

# Commerce Service Economics Bundle

Use this paid Igneos Systems calculator with the input values required by the request. The results are deterministic calculations based on your data; the example is illustrative, not a live observation.

## Public API contract

GET https://igneos.systems/api/v1/commerce/service-economics-bundle.php

MCP tool: commerce_service_economics_bundle

Price: 0.06 USDC (60000 atomic units).

Example quote request:

```bash
curl -si "https://igneos.systems/api/v1/commerce/service-economics-bundle.php?periodMinutes=10000&targetPct=99.5&downtimeMinutes=25&callPrice=0.01&costPerCall=0.002&fixedMonthlyCost=8&paymentFeePct=0&amounts=50%2C30%2C20"
```

Input schema:

```json
{"type": "object", "properties": {"periodMinutes": {"type": "string"}, "targetPct": {"type": "string"}, "downtimeMinutes": {"type": "string"}, "callPrice": {"type": "string"}, "costPerCall": {"type": "string"}, "fixedMonthlyCost": {"type": "string"}, "paymentFeePct": {"type": "string"}, "amounts": {"type": "string"}}, "required": ["periodMinutes", "targetPct", "downtimeMinutes", "callPrice", "costPerCall", "fixedMonthlyCost", "paymentFeePct", "amounts"], "additionalProperties": false}
```

Output schema:

```json
{"type": "object", "properties": {"availability_budget": {"type": "object", "properties": {"allowedDowntimeMinutes": {"type": "string"}, "remainingBudgetMinutes": {"type": "string"}, "observedAvailabilityPct": {"type": "string"}, "withinBudget": {"type": "boolean"}}, "required": ["allowedDowntimeMinutes", "remainingBudgetMinutes", "observedAvailabilityPct", "withinBudget"], "additionalProperties": false}, "api_unit_economics": {"type": "object", "properties": {"netPerCall": {"type": "string"}, "positiveContribution": {"type": "boolean"}, "breakEvenCalls": {"type": "string"}}, "required": ["netPerCall", "positiveContribution", "breakEvenCalls"], "additionalProperties": false}, "portfolio_concentration": {"type": "object", "properties": {"total": {"type": "string"}, "largestSharePct": {"type": "string"}, "hhi": {"type": "string"}}, "required": ["total", "largestSharePct", "hhi"], "additionalProperties": false}}, "required": ["availability_budget", "api_unit_economics", "portfolio_concentration"], "additionalProperties": false}
```

Illustrative example output (not a live observation):

```json
{"availability_budget": {"allowedDowntimeMinutes": "50", "remainingBudgetMinutes": "25", "observedAvailabilityPct": "99.75", "withinBudget": true}, "api_unit_economics": {"netPerCall": "0.008", "positiveContribution": true, "breakEvenCalls": "1000"}, "portfolio_concentration": {"total": "100", "largestSharePct": "50", "hhi": "3800"}}
```

## Execute with x402

1. Send the example request or its equivalent without payment. Expect HTTP 402 and read the `PAYMENT-REQUIRED` header.
2. Use an x402 V2 wallet/client on an offered network with native USDC. Check the exact asset, recipient, amount, expiry, resource and your approved spending limit.
3. Sign the payment authorization with that client and repeat the identical request with `PAYMENT-SIGNATURE`. For a client using the legacy protocol, follow the live quote's `X-PAYMENT` instructions rather than assuming interchangeability.
4. On successful delivery, retain the `PAYMENT-RESPONSE` receipt. Do not create another payment when the result of an earlier attempt is uncertain.
5. For MCP, connect to https://igneos.systems/mcp.php and use the documented tool name. Follow the x402 payment-required result, retry using the supported payment metadata, and save the receipt.

Reference: https://igneos.systems/openapi.json
