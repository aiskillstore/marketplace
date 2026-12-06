---
name: igneos-research-sec-ticker-cik
description: "Use this skill when you need to resolve a US ticker into its SEC company identifier and issuer name. Costs 0.005 USDC per call via x402."
---

# Research Sec Ticker Cik

Use this skill to resolve a US ticker into its SEC company identifier and issuer name. Treat source timestamps and error responses as part of the result; do not infer unavailable data.

## Request

`GET https://igneos.systems/api/v1/research/sec-ticker-cik.php`

MCP tool: `research_sec_ticker_cik`.

Price: 0.005 USDC per call. Check the current quote before signing.

- `ticker`: required; example `AAPL`.

Request the payment challenge:

```bash
curl -si 'https://igneos.systems/api/v1/research/sec-ticker-cik.php?ticker=AAPL'
```

## Payment and result

1. Use a compatible x402 V2 client with an authorized spending limit. Decode the HTTP 402 `PAYMENT-REQUIRED` header and verify the exact URL, amount, asset, network and recipient.
2. Sign the chosen authorization with the wallet and repeat the same request with `PAYMENT-SIGNATURE`. An HTTP 200 response contains the result; retain the `PAYMENT-RESPONSE` receipt. Do not issue a second authorization for an uncertain settlement.
3. For the complete input/output contract, consult [OpenAPI](https://igneos.systems/openapi.json). For MCP, connect to https://igneos.systems/mcp with a payment-capable client.
