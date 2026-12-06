---
name: igneos-finance-budget-variance
description: "Use this skill when you need to compare actual spending with an assigned budget and measure the variance. Costs 0.003 USDC per call via x402."
---

# Finance Budget Variance

Use this skill to compare actual spending with an assigned budget and measure the variance. Treat source timestamps and error responses as part of the result; do not infer unavailable data.

## Request

`GET https://igneos.systems/api/v1/finance/budget-variance.php`

MCP tool: `finance_budget_variance`.

Price: 0.003 USDC per call. Check the current quote before signing.

- `budget`: required; example `100`.
- `actual`: required; example `125`.

Request the payment challenge:

```bash
curl -si 'https://igneos.systems/api/v1/finance/budget-variance.php?budget=100&actual=125'
```

## Payment and result

1. Use a compatible x402 V2 client with an authorized spending limit. Decode the HTTP 402 `PAYMENT-REQUIRED` header and verify the exact URL, amount, asset, network and recipient.
2. Sign the chosen authorization with the wallet and repeat the same request with `PAYMENT-SIGNATURE`. An HTTP 200 response contains the result; retain the `PAYMENT-RESPONSE` receipt. Do not issue a second authorization for an uncertain settlement.
3. For the complete input/output contract, consult [OpenAPI](https://igneos.systems/openapi.json). For MCP, connect to https://igneos.systems/mcp with a payment-capable client.
