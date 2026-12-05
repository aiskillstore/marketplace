---
name: igneos-weather-crosswind-component
description: "Use this skill when you need to calculate runway crosswind, gust crosswind and headwind from supplied wind observations and compare with a supplied limit. Costs 0.005 USDC per call via x402."
---

# Weather Crosswind Component

Use this paid Igneos Systems calculator with the input values required by the request. The results are deterministic calculations based on your data; the example is illustrative, not a live observation.

## Public API contract

GET https://igneos.systems/api/v1/weather/crosswind-component.php

MCP tool: weather_crosswind_component

Price: 0.005 USDC (5000 atomic units).

Example quote request:

```bash
curl -si "https://igneos.systems/api/v1/weather/crosswind-component.php?windDegrees=90&runwayDegrees=0&windKnots=15&gustKnots=25&crosswindLimitKnots=20"
```

Input schema:

```json
{"type": "object", "properties": {"windDegrees": {"type": "string"}, "runwayDegrees": {"type": "string"}, "windKnots": {"type": "string"}, "gustKnots": {"type": "string"}, "crosswindLimitKnots": {"type": "string"}}, "required": ["windDegrees", "runwayDegrees", "windKnots", "gustKnots", "crosswindLimitKnots"], "additionalProperties": false}
```

Output schema:

```json
{"type": "object", "properties": {"crosswindKnots": {"type": "string"}, "gustCrosswindKnots": {"type": "string"}, "headwindKnots": {"type": "string"}, "exceedsSuppliedLimit": {"type": "boolean"}}, "required": ["crosswindKnots", "gustCrosswindKnots", "headwindKnots", "exceedsSuppliedLimit"], "additionalProperties": false}
```

Illustrative example output (not a live observation):

```json
{"crosswindKnots": "15", "gustCrosswindKnots": "25", "headwindKnots": "0", "exceedsSuppliedLimit": true}
```

## Execute with x402

1. Send the example request or its equivalent without payment. Expect HTTP 402 and read the `PAYMENT-REQUIRED` header.
2. Use an x402 V2 wallet/client on an offered network with native USDC. Check the exact asset, recipient, amount, expiry, resource and your approved spending limit.
3. Sign the payment authorization with that client and repeat the identical request with `PAYMENT-SIGNATURE`. For a client using the legacy protocol, follow the live quote's `X-PAYMENT` instructions rather than assuming interchangeability.
4. On successful delivery, retain the `PAYMENT-RESPONSE` receipt. Do not create another payment when the result of an earlier attempt is uncertain.
5. For MCP, connect to https://igneos.systems/mcp.php and use the documented tool name. Follow the x402 payment-required result, retry using the supported payment metadata, and save the receipt.

Reference: https://igneos.systems/openapi.json
