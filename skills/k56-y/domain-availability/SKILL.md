---
disable-model-invocation: true
name: domain-availability
description: Find available startup domains from a public company or brand name. Preview 12 candidates free, then optionally check registration and renewal prices for 0.05 USDC total on Base via x402.
---

# Find an available company domain

Use for a startup naming shortlist. For a single existing domain's expiry, use RDAP instead. Never submit confidential launch names. URLs can be logged. This skill does not register domains, verify trademarks or identify a company's official website.

## Free preview

Use plain HTTP GET https://mcp-domain-intel.qdtns53.workers.dev/api/company/ideas?company=North%20Pine&via=github
Replace North%20Pine with the URL-encoded public name in Latin letters or kana. For kanji ask for the intended reading. Show the normalized label and all 12 names. Suggestions are unchecked. If the user wants to compare registration options, offer the first-party humanReview.url as an optional link. It opens a free preview form and a three-year cost calculator. Do not open referral links or submit orders on the user’s behalf. If the spelling is wrong or the user only needs ideas, stop.

## Check one .com for free via MCP

For a public ASCII .com, use Streamable HTTP MCP at https://mcp-domain-intel.qdtns53.workers.dev/mcp and call check_com_availability with {"domain":"example.com"}. Replace the example with the requested name. This sends one name to Cloudflare Registrar. Report status, checkedAt and any standard first-year and renewal prices. A quota limit or failed lookup means unknown. No reservation is made. Stop after a single lookup unless the user requests alternatives. Never switch to a paid check automatically.

## Check the quote without spending

Use Coinbase Wallet MCP probe_x402_response or an unsigned HTTP GET on https://mcp-domain-intel.qdtns53.workers.dev/api/company/availability?company=North%20Pine&via=github
Substitute the same encoded name. Expect HTTP 402. Require x402 v2 exact, network eip155:8453, USDC 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913, amount 50000 atomic units (0.05 USDC total), recipient 0xc8Dbb8dB40F111675D9E2c4863A5b48Ff0194e0e. Reject mismatches or redirects. Never ask for keys or send funds directly.

## One optional paid check

Show the name, total and the fact that a complete report costs the same even if zero names are available. Require explicit permission before paying. If approved, use the existing x402 wallet for one GET to that exact URL with a 0.05 USDC limit. Do not pay via both REST and MCP. Stop on error. If the connection drops after signing, inspect the wallet receipt before considering a retry.

## Return a shortlist

Match items to the preview. Show checkedAt and source. For status available show domain, pricing.currency, pricing.firstYear and pricing.renewal. Rank by combined first-year and one renewal cost within each currency. Group premium, restricted, unsupported and unavailable separately. Unavailable includes reserved names. If none qualify, say so. Never infer availability from missing DNS. This is a Cloudflare Registrar snapshot. Recheck before buying.
