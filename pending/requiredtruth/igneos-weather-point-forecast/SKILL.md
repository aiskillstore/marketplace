---
name: igneos-weather-point-forecast
description: "Use this skill when you need the official National Weather Service forecast for a US latitude and longitude. Costs 0.005 USDC per call via x402."
---

# Weather Point Forecast

Retrieve upcoming National Weather Service forecast periods for a US coordinate. The response includes the resolved point, nearest place, forecast grid, period start times, temperatures, units, and forecast text.

## Request

Send a GET request to https://igneos.systems/api/v1/weather/point-forecast.php. Supply latitude as `lat` and longitude as `lon` in decimal degrees. Use `limit` to request the number of forecast periods.

```bash
curl -si 'https://igneos.systems/api/v1/weather/point-forecast.php?lat=39.0997&lon=-94.5786&limit=3'
```

## Payment and result

1. Decode the HTTP 402 `PAYMENT-REQUIRED` header. Verify the exact request, network, asset, recipient, and quoted amount before signing. The advertised Base price is 0.005 USDC.
2. Use an authorized x402 v2 client to repeat the same GET with `PAYMENT-SIGNATURE`. Keep the `PAYMENT-RESPONSE` receipt. Check an uncertain settlement before authorizing another payment.
3. Read the response periods and their timestamps. Consult [OpenAPI](https://igneos.systems/openapi.json) for current schemas.

MCP tool: `weather_point_forecast`.
