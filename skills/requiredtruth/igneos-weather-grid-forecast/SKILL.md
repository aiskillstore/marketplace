---
name: igneos-weather-grid-forecast
description: "Use this skill when you need to retrieve upcoming National Weather Service forecasts for a supplied NWS grid. Costs 0.005 USDC per call via x402."
---

# igneos-weather-grid-forecast

Use this skill to retrieve upcoming National Weather Service forecasts for a supplied NWS grid. Check source timestamps; unavailable data is not a negative finding.

## Request

GET https://igneos.systems/api/v1/weather/grid-forecast.php

MCP tool: weather_grid_forecast

Price: 0.005 USDC per call. Office, x and y required; limit defaults to 3.

```bash
curl -si 'https://igneos.systems/api/v1/weather/grid-forecast.php?office=TOP&x=31&y=80&limit=3'
```

## Payment and result

1. Use an authorized x402 V2 client. Decode HTTP 402 PAYMENT-REQUIRED and verify the current resource, network, native USDC asset, recipient, price and expiry against your spending limit.
2. Sign with the wallet and repeat the same request using PAYMENT-SIGNATURE. HTTP 200 returns the result; save PAYMENT-RESPONSE. Do not create another authorization for an uncertain settlement.
3. See https://igneos.systems/openapi.json for complete schemas, or connect to https://igneos.systems/mcp with an x402-aware MCP client.
