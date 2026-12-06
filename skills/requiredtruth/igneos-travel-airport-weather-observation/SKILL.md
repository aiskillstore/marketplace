---
name: igneos-travel-airport-weather-observation
description: "Use this skill when you need to retrieve the latest available official METAR observation for a four-letter ICAO airport code. Costs 0.005 USDC per call via x402."
---

# Travel Airport Weather Observation

Use this skill to retrieve the latest available official METAR observation for a four-letter ICAO airport code. Treat source timestamps and error responses as part of the result; do not infer unavailable data.

## Request

`GET https://igneos.systems/api/v1/travel/airport-weather-observation.php`

MCP tool: `travel_airport_weather_observation`.

Price: 0.005 USDC per call. Check the current quote before signing.

- `station`: required; example `KDTW`.

Request the payment challenge:

```bash
curl -si 'https://igneos.systems/api/v1/travel/airport-weather-observation.php?station=KDTW'
```

## Payment and result

1. Use a compatible x402 V2 client with an authorized spending limit. Decode the HTTP 402 `PAYMENT-REQUIRED` header and verify the exact URL, amount, asset, network and recipient.
2. Sign the chosen authorization with the wallet and repeat the same request with `PAYMENT-SIGNATURE`. An HTTP 200 response contains the result; retain the `PAYMENT-RESPONSE` receipt. Do not issue a second authorization for an uncertain settlement.
3. For the complete input/output contract, consult [OpenAPI](https://igneos.systems/openapi.json). For MCP, connect to https://igneos.systems/mcp with a payment-capable client.
