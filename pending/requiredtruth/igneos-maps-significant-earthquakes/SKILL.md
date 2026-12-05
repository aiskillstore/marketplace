---
name: igneos-maps-significant-earthquakes
description: "Use this skill when you need significant earthquakes worldwide from the past week, with official USGS magnitude and alert data. Costs 0.005 USDC per call via x402."
---

# USGS Significant Earthquakes

List earthquakes from the USGS Significant Earthquakes feed for the past week. Review magnitude, place, tsunami flag and alert level for each returned event.

## Request

Send a GET request. Use `limit` to cap the number of events returned.

```bash
curl -si 'https://igneos.systems/api/v1/maps/significant-earthquakes.php?limit=5'
```

## Payment and result

1. Decode the HTTP 402 `PAYMENT-REQUIRED` header and verify the request URL, amount, network, asset and recipient. The advertised Base price is 0.005 USDC.
2. Repeat the exact request through an authorized x402 v2 client with `PAYMENT-SIGNATURE` and keep the `PAYMENT-RESPONSE` receipt. Reconcile uncertain settlements before paying again.
3. Check the feed timestamp and refer to the [USGS earthquake feed](https://earthquake.usgs.gov/earthquakes/feed/v1.0/) for current official information.

MCP tool: `maps_significant_earthquakes`. See [OpenAPI](https://igneos.systems/openapi.json) for the current schema.
