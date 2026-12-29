<!-- Generated from src/workflows/skill-top-trader-analysis/definition.ts and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Top Trader Analysis: API, Mathematical, and Field Reference

Companion reference for [../SKILL.md](../SKILL.md) (`skill-top-trader-analysis`).

## Official Birdeye API endpoints and CU pricing

All endpoint paths, parameters, and Compute Unit (CU) models below are verified against official Birdeye Data Services documentation:
- [What is Compute Unit Cost](https://data.birdeye.so/docs/guides/what-is-compute-unit-cost)
- [Dynamic Compute Unit Cost](https://data.birdeye.so/docs/guides/compute-unit-cost/dynamic-compute-unit-cost)
- [Error Handling](https://data.birdeye.so/docs/guides/error-handling)

| CLI operation | HTTP endpoint | Official Birdeye documentation | CLI reservation | Upstream Birdeye CU rule |
| --- | --- | --- | --- | --- |
| `token.top-traders` | `GET /defi/v2/tokens/top_traders` | [Token - Top Traders](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/get-defi-v2-tokens-top-traders) | 30 CU fixed | Fixed: 30 CU |

## Step-by-step specification

### 1 · `traders`

- **CLI operation & wire endpoint**: `token.top-traders` (`GET /defi/v2/tokens/top_traders`)
- **Official Birdeye reference**: [Token - Top Traders](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/get-defi-v2-tokens-top-traders)
- **Active mode & max calls**: Default; max calls per run: 1
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `address`, `time_frame: traderWindow` (default `24h`), `sort_by: traderSort` (default `volume_usd`), `sort_type: "desc"`, `limit: min(10, scanLimit)`.
- **Extracted fields & units**: Maps `owner -> wallet`, `volumeUsd`, `volumeBuyUSD -> buyUsd`, `volumeSellUSD -> sellUsd`, `realizedPnl -> realizedPnlUsd` (signed USD), `unrealizedPnl -> unrealizedPnlUsd` (signed USD), `holdVolume -> holdingTokens`, `holdVolumeUsd -> holdingUsd`, `tags -> labels`.
- **Missing or failure behavior**: Upstream failure appends `Trader source unavailable` to `missing` (`status: "partial"`). `has_more === true` appends pagination truncation notice.

## Complete derivations and rules

**Decision rules: Token-Scoped PnL and Ranking Accounting**

### Ranking and accounting separation

1. **Window constraint**: `--trader-window` accepts 16 relative windows $\{\texttt{30m}, \texttt{1h}, \texttt{2h}, \texttt{4h}, \texttt{6h}, \texttt{8h}, \texttt{12h}, \texttt{24h}, \texttt{2d}, \texttt{3d}, \texttt{7d}, \texttt{14d}, \texttt{30d}, \texttt{60d}, \texttt{90d}, \texttt{all\_time}\}$. Arbitrary Unix `--from/--to` timestamps are rejected at preflight.
2. **Sort basis**:
   - `volume_usd`: total USD turnover ($\texttt{volumeBuyUSD} + \texttt{volumeSellUSD}$); high turnover frequently identifies MEV, arbitrage, or market-making bots with negative realized PnL.
   - `realized_pnl` / `unrealized_pnl` / `total_pnl`: token-specific USD profit over the window.
   - `hold_volume`: current token balance held by traders active in the window.
3. **Strict scope rule**: $\Pi_{w, \text{token}}$ applies solely to this mint. Current `holdingUsd` is a point-in-time balance and does not prove the tokens were bought inside `traderWindow`.

## Extended notes and edge cases

### Why high-volume top traders often show negative realized PnL

When `--trader-sort volume_usd` (the default) is active, the top ranks on high-volume Solana tokens are typically sandwich/arbitrage bots or high-frequency market makers executing thousands of two-sided swaps with tight spreads or fee drag. Switch explicitly to `--trader-sort realized_pnl` or `--trader-sort total_pnl` whenever the user's question is about *profitable* traders rather than *active* traders.

## Output field dictionary

### Envelope invariants

- `schemaVersion`: integer `1`.
- `data.status` and `meta.coverage`: `"complete-for-requested-scope"` (CLI exit code `0`) when every planned step and required check succeeded, or `"partial"` (CLI exit code `5`) when any step failed, returned empty, truncated pages, or left required observations unknown. Always parse stdout JSON on exit code `5`.
- `data.missing`: array explaining every skipped, truncated, or unavailable step or metric.
- `meta.retrievedAt`: ISO-8601 UTC retrieval timestamp.
- `meta.cu`: local SQLite ledger reservation summary (`attempts`, `estimatedCu`, `uncertainCu`).
- `--short` behavior: compacts large raw `data.sources` arrays to 5 preview items on stdout (`meta.outputTruncation`) while preserving full derived findings and full SQLite history.

### Skill-specific fields

| JSON path | Type | Meaning |
| --- | --- | --- |
| `data.skillAnalysis.findings[0].summary` | `object` | `{ window, ranking, observedTraders, pnlScope: "this token only" }`. |
| `data.skillAnalysis.findings[0].tables[0].rows[]` | `array` | Up to 10 normalized trader objects (`rank`, `wallet`, `volumeUsd`, `buyUsd`, `sellUsd`, `buyTrades`, `sellTrades`, `realizedPnlUsd`, `unrealizedPnlUsd`, `holdingTokens`, `holdingUsd`, `labels`). |

## Companion files in this package

- [../SKILL.md](../SKILL.md): quick operational guide, mode matrix, and display template.
- [preflight.md](preflight.md): credential check, `--estimate-cu`, and `--max-cu` session budgeting.
- [presentation.md](presentation.md): unit, `null`-preservation, and window-isolation rules.
- [errors.md](errors.md): CLI exit codes, application error codes, and upstream HTTP statuses.
- [glossary.md](glossary.md): Birdeye Data terms, plan tiers, and metric definitions.
