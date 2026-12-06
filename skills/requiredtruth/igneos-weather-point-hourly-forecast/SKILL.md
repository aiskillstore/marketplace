---
name: igneos-weather-point-hourly-forecast
description: "Use this skill when you need upcoming hourly National Weather Service forecasts for a US latitude and longitude. Costs 0.005 USDC per call via x402."
---

# NWS Hourly Forecast

Retrieve upcoming hourly National Weather Service forecasts for a US coordinate. Read the start times and temperature units returned for each forecast period.

## Request

Send a GET request with latitude and longitude in decimal degrees. Set `limit` to cap the returned hourly periods.

```bash
curl -si 'https://igneos.systems/api/v1/weather/point-hourly-forecast.php?lat=47.6062&lon=-122.3321&limit=6'
```

## Payment and result

1. Decode the HTTP 402 `PAYMENT-REQUIRED` header and verify the request URL, amount, asset, network and recipient. The advertised Base price is 0.005 USDC.
2. Repeat the exact request with an authorized x402 v2 client using `PAYMENT-SIGNATURE`. Keep the `PAYMENT-RESPONSE` receipt and reconcile uncertain settlements before authorizing another payment.
3. Consult [OpenAPI](https://igneos.systems/openapi.json) for the current contract.

MCP tool: `weather_point_hourly_forecast`.
