---
name: igneos-finance-portfolio-concentration
description: "Use this skill when you need to calculate largest position share and concentration index for supplied amounts. Costs 0.005 USDC per call via x402."
---

# Finance Portfolio Concentration

Use this paid Igneos Systems calculator with the input values required by the request. The results are deterministic calculations based on your data; the example is illustrative, not a live observation.

## Public API contract

GET https://igneos.systems/api/v1/finance/portfolio-concentration.php

MCP tool: finance_portfolio_concentration

Price: 0.005 USDC (5000 atomic units).

Example quote request:

```bash
curl -si "https://igneos.systems/api/v1/finance/portfolio-concentration.php?amounts=50%2C30%2C20"
```

Input schema:

```json
{"type": "object", "properties": {"amounts": {"type": "string"}}, "required": ["amounts"], "additionalProperties": false}
```

Output schema:

```json
{"type": "object", "properties": {"total": {"type": "string"}, "largestSharePct": {"type": "string"}, "hhi": {"type": "string"}}, "required": ["total", "largestSharePct", "hhi"], "additionalProperties": false}
```

Illustrative example output (not a live observation):

```json
{"total": "100", "largestSharePct": "50", "hhi": "3800"}
```

## Execute with x402

1. Send the example request or its equivalent without payment. Expect HTTP 402 and read the `PAYMENT-REQUIRED` header.
2. Use an x402 V2 wallet/client on an offered network with native USDC. Check the exact asset, recipient, amount, expiry, resource and your approved spending limit.
3. Sign the payment authorization with that client and repeat the identical request with `PAYMENT-SIGNATURE`. For a client using the legacy protocol, follow the live quote's `X-PAYMENT` instructions rather than assuming interchangeability.
4. On successful delivery, retain the `PAYMENT-RESPONSE` receipt. Do not create another payment when the result of an earlier attempt is uncertain.
5. For MCP, connect to https://igneos.systems/mcp.php and use the documented tool name. Follow the x402 payment-required result, retry using the supported payment metadata, and save the receipt.

Reference: https://igneos.systems/openapi.json
