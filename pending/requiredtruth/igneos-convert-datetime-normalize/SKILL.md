---
name: igneos-convert-datetime-normalize
description: "Parse Unix s/ms/us/ns, ISO-8601 or RFC-2822 times to UTC, convert to IANA zones, ISO week and the calendar and business-day delta to a second time. Price: 0.002 USDC per call."
---

# Convert Datetime Normalize

Parse Unix s/ms/us/ns, ISO-8601 or RFC-2822 times to UTC, convert to IANA zones, ISO week and the calendar and business-day delta to a second time.

**Price:** 0.002 USDC per successful paid call.

## When to use

Use when an agent needs a precise normalized representation.

## Request

- HTTP: `GET https://igneos.systems/api/v1/convert/datetime-normalize.php`
- MCP: `convert_datetime_normalize` at `https://igneos.systems/mcp.php`
- [Full product skill](https://igneos.systems/skills/igneos-convert-datetime-normalize/SKILL.md)
- [Current request and response schemas](https://igneos.systems/openapi.json)

Read the live catalog entry to obtain the exact parameter names, types, and an example request:

```sh
curl -fsS https://igneos.systems/x402.json | jq --arg url 'https://igneos.systems/api/v1/convert/datetime-normalize.php' '.resources[] | select(.url == $url) | {method, priceUsd, input, output, accepts}'
```

Use the example as a template, replacing its values with the inputs needed by your task. The published response schema defines the returned fields.

## Payment workflow

1. Make the request with the documented query parameters to receive the x402 V2 payment terms.
2. Verify the resource, native USDC asset, recipient, network and exact price in the live payment-required response. Use a funded, operator-authorized wallet on an offered network.
3. Use a compatible x402 client to sign and retry the same request. Save the successful response and settlement receipt; if the result is uncertain, reconcile the original payment before attempting a new one.
4. Over MCP, call the named tool, inspect the structured payment-required result, and use a compatible x402 MCP client to retry with the payment metadata.

For agent integration, see [Igneos Systems](https://igneos.systems), [x402](https://www.x402.org/) and the [AgentCore payments setup](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/payments-getting-started.html).
