---
name: igneos-finance-treasury-average-interest-rate
description: "Use this skill when you need the US Treasury's reported monthly average interest rate for a Treasury security category. Costs 0.005 USDC per call via x402."
---

# Treasury Average Interest Rate

Retrieve the US Treasury-reported average rate for a security category. Use the returned month to identify the reporting period. The rate is a monthly observation.

## Request

Send a GET request with the security category. This example requests Treasury notes.

```bash
curl -si 'https://igneos.systems/api/v1/finance/treasury-average-interest-rate.php?security=notes'
```

## Payment and result

1. Decode the HTTP 402 `PAYMENT-REQUIRED` header and verify the request URL, amount, asset, network, and recipient. The verified Base price is 0.005 USDC.
2. Repeat the exact request through an authorized x402 v2 client with `PAYMENT-SIGNATURE`. Save the `PAYMENT-RESPONSE` receipt and reconcile uncertain payments before authorizing another.
3. Read `month` and `averageRatePercent` for the current reported observation. Use `priorMonth`, `priorAverageRatePercent`, and `changePercentagePoints` when present to compare with the previous observation.

See the [API schema](https://igneos.systems/openapi.json) for the complete input and response fields.
