---
name: igneos-maps-geofence-check
description: "Use this skill when you need to check whether a coordinate is inside a circular geofence using great-circle distance. Costs 0.003 USDC per call via x402."
---

# Maps Geofence Check

Use this paid Igneos Systems calculator with the input values required by the request. The results are deterministic calculations based on your data; the example is illustrative, not a live observation.

## Public API contract

GET https://igneos.systems/api/v1/maps/geofence-check.php

MCP tool: maps_geofence_check

Price: 0.003 USDC (3000 atomic units).

Example quote request:

```bash
curl -si "https://igneos.systems/api/v1/maps/geofence-check.php?centerLat=0&centerLon=179.9&pointLat=0&pointLon=-179.9&radiusMeters=25000"
```

Input schema:

```json
{"type": "object", "properties": {"centerLat": {"type": "string"}, "centerLon": {"type": "string"}, "pointLat": {"type": "string"}, "pointLon": {"type": "string"}, "radiusMeters": {"type": "string"}}, "required": ["centerLat", "centerLon", "pointLat", "pointLon", "radiusMeters"], "additionalProperties": false}
```

Output schema:

```json
{"type": "object", "properties": {"distanceMeters": {"type": "string"}, "inside": {"type": "boolean"}}, "required": ["distanceMeters", "inside"], "additionalProperties": false}
```

Illustrative example output (not a live observation):

```json
{"distanceMeters": "22239.016047", "inside": true}
```

## Execute with x402

1. Send the example request or its equivalent without payment. Expect HTTP 402 and read the `PAYMENT-REQUIRED` header.
2. Use an x402 V2 wallet/client on an offered network with native USDC. Check the exact asset, recipient, amount, expiry, resource and your approved spending limit.
3. Sign the payment authorization with that client and repeat the identical request with `PAYMENT-SIGNATURE`. For a client using the legacy protocol, follow the live quote's `X-PAYMENT` instructions rather than assuming interchangeability.
4. On successful delivery, retain the `PAYMENT-RESPONSE` receipt. Do not create another payment when the result of an earlier attempt is uncertain.
5. For MCP, connect to https://igneos.systems/mcp.php and use the documented tool name. Follow the x402 payment-required result, retry using the supported payment metadata, and save the receipt.

Reference: https://igneos.systems/openapi.json
