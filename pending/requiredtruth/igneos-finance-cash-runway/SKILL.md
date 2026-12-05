---
name: igneos-finance-cash-runway
description: "Use this skill when you need to estimate cash burn and runway from available cash, monthly income and monthly costs. Costs 0.005 USDC per call via x402."
---

# Finance Cash Runway

Use this skill to estimate cash burn and runway from available cash, monthly income and monthly costs. Treat source timestamps and error responses as part of the result; do not infer unavailable data.

## Request

`GET https://igneos.systems/api/v1/finance/cash-runway.php`

MCP tool: `finance_cash_runway`.

Price: 0.005 USDC per call. Check the current quote before signing.

- `cash`: required; example `1000`.
- `monthlyIncome`: required; example `100`.
- `monthlyCost`: required; example `300`.

Request the payment challenge:

```bash
curl -si 'https://igneos.systems/api/v1/finance/cash-runway.php?cash=1000&monthlyIncome=100&monthlyCost=300'
```

## Payment and result

1. Use a compatible x402 V2 client with an authorized spending limit. Decode the HTTP 402 `PAYMENT-REQUIRED` header and verify the exact URL, amount, asset, network and recipient.
2. Sign the chosen authorization with the wallet and repeat the same request with `PAYMENT-SIGNATURE`. An HTTP 200 response contains the result; retain the `PAYMENT-RESPONSE` receipt. Do not issue a second authorization for an uncertain settlement.
3. For the complete input/output contract, consult [OpenAPI](https://igneos.systems/openapi.json). For MCP, connect to https://igneos.systems/mcp with a payment-capable client.
