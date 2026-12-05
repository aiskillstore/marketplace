---
name: igneos-travel-connection-buffer
description: "Use this skill when you need to evaluate connection time and minimum transfer buffer using timezone-aware timestamps. Costs 0.003 USDC per call via x402."
---

# Travel Connection Buffer

Use this paid Igneos Systems calculator with the input values required by the request. The results are deterministic calculations based on your data; the example is illustrative, not a live observation.

## Public API contract

GET https://igneos.systems/api/v1/travel/connection-buffer.php

MCP tool: travel_connection_buffer

Price: 0.003 USDC (3000 atomic units).

Example quote request:

```bash
curl -si "https://igneos.systems/api/v1/travel/connection-buffer.php?arrival=2026-11-30T10%3A00%3A00-05%3A00&departure=2026-11-30T17%3A00%3A00Z&minimumMinutes=90"
```

Input schema:

```json
{"type": "object", "properties": {"arrival": {"type": "string"}, "departure": {"type": "string"}, "minimumMinutes": {"type": "string"}}, "required": ["arrival", "departure", "minimumMinutes"], "additionalProperties": false}
```

Output schema:

```json
{"type": "object", "properties": {"connectionMinutes": {"type": "string"}, "bufferMinutes": {"type": "string"}, "meetsMinimum": {"type": "boolean"}}, "required": ["connectionMinutes", "bufferMinutes", "meetsMinimum"], "additionalProperties": false}
```

Illustrative example output (not a live observation):

```json
{"connectionMinutes": "120", "bufferMinutes": "30", "meetsMinimum": true}
```

## Execute with x402

1. Send the example request or its equivalent without payment. Expect HTTP 402 and read the `PAYMENT-REQUIRED` header.
2. Use an x402 V2 wallet/client on an offered network with native USDC. Check the exact asset, recipient, amount, expiry, resource and your approved spending limit.
3. Sign the payment authorization with that client and repeat the identical request with `PAYMENT-SIGNATURE`. For a client using the legacy protocol, follow the live quote's `X-PAYMENT` instructions rather than assuming interchangeability.
4. On successful delivery, retain the `PAYMENT-RESPONSE` receipt. Do not create another payment when the result of an earlier attempt is uncertain.
5. For MCP, connect to https://igneos.systems/mcp.php and use the documented tool name. Follow the x402 payment-required result, retry using the supported payment metadata, and save the receipt.

Reference: https://igneos.systems/openapi.json
