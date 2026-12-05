---
name: igneos-weather-point-active-alerts
description: "Use this skill when you need active National Weather Service alerts covering a US latitude and longitude. Costs 0.005 USDC per call via x402."
---

# Weather Point Active Alerts

Retrieve active National Weather Service alerts for a US coordinate, including the event, severity, expiration and affected areas.

## Request

Send a GET request with `lat` and `lon` in decimal degrees. Use `limit` to bound the returned alerts.

```bash
curl -si 'https://igneos.systems/api/v1/weather/point-active-alerts.php?lat=25.7617&lon=-80.1918&limit=3'
```

## Payment and response

1. Decode the HTTP 402 `PAYMENT-REQUIRED` header and verify the URL, amount, asset, network and recipient. The advertised Base price is 0.005 USDC.
2. Use an authorized x402 v2 client to repeat the exact request with `PAYMENT-SIGNATURE`. Keep the `PAYMENT-RESPONSE` receipt and reconcile an uncertain settlement before authorizing another payment.
3. Read `alerts`, `count`, and `retrievedAt`. An empty alert list describes the upstream result at retrieval time. Consult [OpenAPI](https://igneos.systems/openapi.json) for the current schema.

MCP tool: `weather_point_active_alerts`.
