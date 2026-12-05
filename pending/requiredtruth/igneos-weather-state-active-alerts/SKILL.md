---
name: igneos-weather-state-active-alerts
description: "Use this skill when you need to retrieve active official US weather alerts for a specified state. Costs 0.005 USDC per call via x402."
---

# Weather State Active Alerts

Use this skill to retrieve active official US weather alerts for a specified state. Treat source timestamps and error responses as part of the result; do not infer unavailable data.

## Request

`GET https://igneos.systems/api/v1/weather/state-active-alerts.php`

MCP tool: `weather_state_active_alerts`.

Price: 0.005 USDC per call. Check the current quote before signing.

- `state`: required; example `MI`.
- `limit`: optional; example `3`.

Request the payment challenge:

```bash
curl -si 'https://igneos.systems/api/v1/weather/state-active-alerts.php?state=MI&limit=3'
```

## Payment and result

1. Use a compatible x402 V2 client with an authorized spending limit. Decode the HTTP 402 `PAYMENT-REQUIRED` header and verify the exact URL, amount, asset, network and recipient.
2. Sign the chosen authorization with the wallet and repeat the same request with `PAYMENT-SIGNATURE`. An HTTP 200 response contains the result; retain the `PAYMENT-RESPONSE` receipt. Do not issue a second authorization for an uncertain settlement.
3. For the complete input/output contract, consult [OpenAPI](https://igneos.systems/openapi.json). For MCP, connect to https://igneos.systems/mcp with a payment-capable client.
