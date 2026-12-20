---
name: bitpont-jupiter-vault
description: Verify the Solana Jupiter Lend vault for SOL collateral and USDC debt using Bitpont. Use for exact vault address, token mints, decimal precision and direction checks when integrating a market selector.
license: Bitpont public integration materials license
---

# Check the SOL collateral and USDC debt vault

Use Bitpont’s hosted vault catalog for current lookups. Treat a supplied snapshot as historical evidence only. Choose one live method once. Never send a wallet address or a requested amount.

- With an [existing MCP client](https://www.bitpont.com/help/ai-agents/connect-bitpont-mcp/), use Streamable HTTP at `https://www.bitpont.com/api/v1/mcp`. Keep tool approvals enabled. Inspect `bitpont_getTool` with `{"name":"bitpont_read_jupiter_lending_vaults"}`. Proceed only for that exact name and resource `jupiter-lending.vaults` with method `GET`, scope `discovery:read`, public access, a read-only hint and a false destructive hint. Approve only `bitpont_callTool` with `{"name":"bitpont_read_jupiter_lending_vaults","arguments":{}}`. The dispatcher also supports other actions.
- With Node.js 24.2+ and the local helper available, run `node scripts/check.mjs --live` from this skill’s directory. It makes one [public GET](https://www.bitpont.com/api/v1/read/jupiter-lending.vaults).
- Without either tool, inspect the public GET response directly. Do not retry on errors. Respect any rate-limit delay.

For direct GETs, require HTTP 200. Reject 206 Partial Content even if the body contains valid JSON.

For raw responses, require an available, observed, unpaginated snapshot from `jupiter-lend` on `mainnet-beta`. Stop if the snapshot, its data, the matched vault or its assets report errors or stale, partial, degraded or expired data. Match one registered, identity-resolved ordinary vault with ID 1 and address `nMzVs8GiXMVUENEwkev7JZfDcCENmz18ScheeVRdnb1`. Reject duplicates, any mismatch and token baskets. Require exactly one resolved asset per side with the following fields.

| Role | Symbol | Mint | Decimals |
| --- | --- | --- | --- |
| Collateral | SOL | `So11111111111111111111111111111111111111112` | 9 |
| Debt | USDC | `EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v` | 6 |

Report the observation time in UTC, both roles and mints, decimals, vault address and [Bitpont market page](https://www.bitpont.com/earn/solana/borrow/jupiter/1/) only after verification. A match identifies the market. It cannot establish current borrowing capacity or account eligibility. Stop before any quote, wallet connection, signature or transaction.

## License

Bitpont publishes the first-party code, examples and documentation in this
repository as public integration materials under the terms below.
Source: https://www.bitpont.com/terms/#developer-license

Public integration materials license

Copyright © 2026 Bitpont. These permissions apply only to the first-party SDK, declarations, examples and API documentation expressly published through Bitpont’s public downloads.

You may use, copy, modify and distribute those integration materials as needed to develop, operate and distribute integrations with the Bitpont API, including commercial applications, without an additional copyright-license fee. Retain this notice with substantial copies and identify material modifications. API access, usage limits and separately agreed commercial charges still apply; this is not a promise of free or uninterrupted API service.

You retain rights in your independently created code. This license does not require you to publish it or transfer it to LIMIT SRL. It grants no rights to Bitpont’s proprietary backend, a white-label copy of the application, or its branding as your own. Third-party licenses and mandatory rights remain unaffected.

To the extent permitted by law, these integration materials are supplied as-is, without a warranty of fitness or continuous availability. Nothing excludes liability or remedies that cannot lawfully be excluded.
