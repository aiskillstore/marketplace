---
name: igneos-commerce-contribution-margin
description: "Calculate contribution margin for product and pricing analysis. Price: 0.002 USDC per call."
---

# Commerce Contribution Margin

Calculate contribution margin for product and pricing analysis.

**Price:** 0.002 USDC per successful paid call.

## Request

- HTTP: `GET https://igneos.systems/api/v1/commerce/contribution-margin.php`
- MCP: `commerce_contribution_margin` at `https://igneos.systems/mcp.php`
- [Full product skill](https://igneos.systems/skills/igneos-commerce-contribution-margin/SKILL.md)
- [OpenAPI schema](https://igneos.systems/openapi.json)

Use the exact request example and response schema in the [live product catalog](https://igneos.systems/x402.json). Confirm the current price and offered payment network before signing.

## Payment workflow

1. Request the product with its documented parameters and read the HTTP 402 PAYMENT-REQUIRED header.
2. Verify the resource, exact USDC amount, asset, network and recipient using an operator-authorized x402 V2 wallet.
3. Retry the same request with PAYMENT-SIGNATURE and retain the PAYMENT-RESPONSE receipt. Reconcile any uncertain payment before authorizing another.
