---
name: igneos-finance-treasury-exchange-rate
description: "Use this skill when you need the official US Treasury reporting rate for a supported currency. Costs 0.005 USDC per call via x402."
---

# Treasury Exchange Rate

Retrieve the US Treasury reporting exchange rate for a supported ISO currency code. The result includes foreign currency units per US dollar, the record date, and the effective date. Use the dates to distinguish this reporting rate from current market prices.

## Request

Send a GET request with the `currency` parameter.

```bash
curl -si 'https://igneos.systems/api/v1/finance/treasury-exchange-rate.php?currency=EUR'
```

## Payment and result

1. Decode the HTTP 402 `PAYMENT-REQUIRED` header and verify the request URL, amount, asset, network, and recipient. The advertised Base price is 0.005 USDC.
2. Repeat the exact request through an authorized x402 v2 client with `PAYMENT-SIGNATURE`. Keep the `PAYMENT-RESPONSE` receipt and reconcile uncertain settlements before authorizing another payment.
3. Read `unitsPerUsd`, `recordDate`, and `effectiveDate`. See [OpenAPI](https://igneos.systems/openapi.json) for the supported currencies and current response schema.

MCP tool: `finance_treasury_exchange_rate`.
