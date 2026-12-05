---
name: igneos-commerce-api-unit-economics
description: "Use this skill when you need to estimate contribution per API call and calculate the monthly break-even volume from your own prices and costs. Costs 0.005 USDC per call via x402."
---

# Commerce Api Unit Economics

Use this skill to estimate contribution per API call and calculate the monthly break-even volume from your own prices and costs. Treat source timestamps and error responses as part of the result; do not infer unavailable data.

## Request

`GET https://igneos.systems/api/v1/commerce/api-unit-economics.php`

MCP tool: `commerce_api_unit_economics`.

Price: 0.005 USDC per call. Check the current quote before signing.

- `callPrice`: required; example `0.01`.
- `costPerCall`: required; example `0.002`.
- `fixedMonthlyCost`: required; example `8`.
- `paymentFeePct`: required; example `0`.

Request the payment challenge:

```bash
curl -si 'https://igneos.systems/api/v1/commerce/api-unit-economics.php?callPrice=0.01&costPerCall=0.002&fixedMonthlyCost=8&paymentFeePct=0'
```

## Payment and result

1. Use a compatible x402 V2 client with an authorized spending limit. Decode the HTTP 402 `PAYMENT-REQUIRED` header and verify the exact URL, amount, asset, network and recipient.
2. Sign the chosen authorization with the wallet and repeat the same request with `PAYMENT-SIGNATURE`. An HTTP 200 response contains the result; retain the `PAYMENT-RESPONSE` receipt. Do not issue a second authorization for an uncertain settlement.
3. For the complete input/output contract, consult [OpenAPI](https://igneos.systems/openapi.json). For MCP, connect to https://igneos.systems/mcp with a payment-capable client.
