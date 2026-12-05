---
name: igneos-infra-cidr-overlap-check
description: "Use this skill when you need to check IPv4 or IPv6 CIDR overlap, containment and address counts before allocating network ranges. Costs 0.003 USDC per call via x402."
---

# Infra Cidr Overlap Check

Use this paid Igneos Systems calculator with the input values required by the request. The results are deterministic calculations based on your data; the example is illustrative, not a live observation.

## Public API contract

GET https://igneos.systems/api/v1/infra/cidr-overlap-check.php

MCP tool: infra_cidr_overlap_check

Price: 0.003 USDC (3000 atomic units).

Example quote request:

```bash
curl -si "https://igneos.systems/api/v1/infra/cidr-overlap-check.php?networkA=10.0.0.0%2F16&networkB=10.0.1.0%2F24"
```

Input schema:

```json
{"type": "object", "properties": {"networkA": {"type": "string"}, "networkB": {"type": "string"}}, "required": ["networkA", "networkB"], "additionalProperties": false}
```

Output schema:

```json
{"type": "object", "properties": {"overlap": {"type": "boolean"}, "aContainsB": {"type": "boolean"}, "bContainsA": {"type": "boolean"}, "addressCountA": {"type": "string"}, "addressCountB": {"type": "string"}}, "required": ["overlap", "aContainsB", "bContainsA", "addressCountA", "addressCountB"], "additionalProperties": false}
```

Illustrative example output (not a live observation):

```json
{"overlap": true, "aContainsB": true, "bContainsA": false, "addressCountA": "65536", "addressCountB": "256"}
```

## Execute with x402

1. Send the example request or its equivalent without payment. Expect HTTP 402 and read the `PAYMENT-REQUIRED` header.
2. Use an x402 V2 wallet/client on an offered network with native USDC. Check the exact asset, recipient, amount, expiry, resource and your approved spending limit.
3. Sign the payment authorization with that client and repeat the identical request with `PAYMENT-SIGNATURE`. For a client using the legacy protocol, follow the live quote's `X-PAYMENT` instructions rather than assuming interchangeability.
4. On successful delivery, retain the `PAYMENT-RESPONSE` receipt. Do not create another payment when the result of an earlier attempt is uncertain.
5. For MCP, connect to https://igneos.systems/mcp.php and use the documented tool name. Follow the x402 payment-required result, retry using the supported payment metadata, and save the receipt.

Reference: https://igneos.systems/openapi.json
