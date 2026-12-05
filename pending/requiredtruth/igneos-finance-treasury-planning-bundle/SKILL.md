---
name: igneos-finance-treasury-planning-bundle
description: "Use this skill when you need to calculate loan obligations, conversion costs and cash runway from supplied assumptions. Costs 0.06 USDC per call via x402."
---

# Finance Treasury Planning Bundle

Use this paid Igneos Systems calculator with the input values required by the request. The results are deterministic calculations based on your data; the example is illustrative, not a live observation.

## Public API contract

GET https://igneos.systems/api/v1/finance/treasury-planning-bundle.php

MCP tool: finance_treasury_planning_bundle

Price: 0.06 USDC (60000 atomic units).

Example quote request:

```bash
curl -si "https://igneos.systems/api/v1/finance/treasury-planning-bundle.php?principal=10000&annualRatePct=0&months=10&amount=100&quotedRate=0.9&feePct=1&cash=1000&monthlyIncome=100&monthlyCost=300"
```

Input schema:

```json
{"type": "object", "properties": {"principal": {"type": "string"}, "annualRatePct": {"type": "string"}, "months": {"type": "string"}, "amount": {"type": "string"}, "quotedRate": {"type": "string"}, "feePct": {"type": "string"}, "cash": {"type": "string"}, "monthlyIncome": {"type": "string"}, "monthlyCost": {"type": "string"}}, "required": ["principal", "annualRatePct", "months", "amount", "quotedRate", "feePct", "cash", "monthlyIncome", "monthlyCost"], "additionalProperties": false}
```

Output schema:

```json
{"type": "object", "properties": {"loan_amortization": {"type": "object", "properties": {"monthlyPayment": {"type": "string"}, "totalInterest": {"type": "string"}, "totalRepayment": {"type": "string"}}, "required": ["monthlyPayment", "totalInterest", "totalRepayment"], "additionalProperties": false}, "fx_conversion_cost": {"type": "object", "properties": {"grossConverted": {"type": "string"}, "feeInDestinationCurrency": {"type": "string"}, "netConverted": {"type": "string"}}, "required": ["grossConverted", "feeInDestinationCurrency", "netConverted"], "additionalProperties": false}, "cash_runway": {"type": "object", "properties": {"monthlyNetBurn": {"type": "string"}, "runwayMonths": {"type": "string"}, "cashAfterThreeMonths": {"type": "string"}}, "required": ["monthlyNetBurn", "runwayMonths", "cashAfterThreeMonths"], "additionalProperties": false}}, "required": ["loan_amortization", "fx_conversion_cost", "cash_runway"], "additionalProperties": false}
```

Illustrative example output (not a live observation):

```json
{"loan_amortization": {"monthlyPayment": "1000", "totalInterest": "0", "totalRepayment": "10000"}, "fx_conversion_cost": {"grossConverted": "90", "feeInDestinationCurrency": "0.9", "netConverted": "89.1"}, "cash_runway": {"monthlyNetBurn": "200", "runwayMonths": "5", "cashAfterThreeMonths": "400"}}
```

## Execute with x402

1. Send the example request or its equivalent without payment. Expect HTTP 402 and read the `PAYMENT-REQUIRED` header.
2. Use an x402 V2 wallet/client on an offered network with native USDC. Check the exact asset, recipient, amount, expiry, resource and your approved spending limit.
3. Sign the payment authorization with that client and repeat the identical request with `PAYMENT-SIGNATURE`. For a client using the legacy protocol, follow the live quote's `X-PAYMENT` instructions rather than assuming interchangeability.
4. On successful delivery, retain the `PAYMENT-RESPONSE` receipt. Do not create another payment when the result of an earlier attempt is uncertain.
5. For MCP, connect to https://igneos.systems/mcp.php and use the documented tool name. Follow the x402 payment-required result, retry using the supported payment metadata, and save the receipt.

Reference: https://igneos.systems/openapi.json
