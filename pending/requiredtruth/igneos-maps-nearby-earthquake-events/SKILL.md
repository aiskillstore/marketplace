---
name: igneos-maps-nearby-earthquake-events
description: "Use this skill when you need to find past-day USGS earthquake events near a coordinate and magnitude threshold. Costs 0.005 USDC per call via x402."
---

# igneos-maps-nearby-earthquake-events

Use this skill to find past-day USGS earthquake events near a coordinate and magnitude threshold. Check source timestamps; unavailable data is not a negative finding.

## Request

GET https://igneos.systems/api/v1/maps/nearby-earthquake-events.php

MCP tool: maps_nearby_earthquake_events

Price: 0.005 USDC per call. Latitude, longitude and radiusKm required; minMagnitude defaults to 2.5, limit defaults to 3.

```bash
curl -si 'https://igneos.systems/api/v1/maps/nearby-earthquake-events.php?lat=37.77&lon=-122.42&radiusKm=500&minMagnitude=2.5&limit=3'
```

## Payment and result

1. Use an authorized x402 V2 client. Decode HTTP 402 PAYMENT-REQUIRED and verify the current resource, network, native USDC asset, recipient, price and expiry against your spending limit.
2. Sign with the wallet and repeat the same request using PAYMENT-SIGNATURE. HTTP 200 returns the result; save PAYMENT-RESPONSE. Do not create another authorization for an uncertain settlement.
3. See https://igneos.systems/openapi.json for complete schemas, or connect to https://igneos.systems/mcp with an x402-aware MCP client.
