<!-- Generated from src/workflows/skill-smart-money-profile/definition.ts and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Smart Money Profile: API, Mathematical, and Field Reference

Companion reference for [../SKILL.md](../SKILL.md) (`skill-smart-money-profile`).

## Official Birdeye API endpoints and CU pricing

All endpoint paths, parameters, and Compute Unit (CU) models below are verified against official Birdeye Data Services documentation:
- [What is Compute Unit Cost](https://data.birdeye.so/docs/guides/what-is-compute-unit-cost)
- [Dynamic Compute Unit Cost](https://data.birdeye.so/docs/guides/compute-unit-cost/dynamic-compute-unit-cost)
- [Error Handling](https://data.birdeye.so/docs/guides/error-handling)

| CLI operation | HTTP endpoint | Official Birdeye documentation | CLI reservation | Upstream Birdeye CU rule |
| --- | --- | --- | --- | --- |
| `portfolio.pnl-summary` | `GET /wallet/v2/pnl/summary` | [Wallet - PnL Summary](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/get-wallet-v2-pnl-summary) | 30 CU fixed | Fixed: 30 CU |
| `portfolio.pnl-details` | `POST /wallet/v2/pnl/details` | [Wallet - PnL Details](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/post-wallet-v2-pnl-details) | 30 CU fixed | Fixed: 30 CU |
| `portfolio.trades` | `GET /trader/txs/seek_by_time` | [Trader - Trades Seek By Time](https://data.birdeye.so/docs/data-api/transactions/get-trader-txs-seek-by-time) | 12 CU fixed | Fixed: 12 CU |
| `portfolio.net-worth-history` | `GET /wallet/v2/net-worth` | [Wallet - Net Worth Chart](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/get-wallet-v2-net-worth) | 50 CU fixed | Fixed: 50 CU |

## Step-by-step specification

### 1-2 · `pnl7`, `pnl30`

- **CLI operation & wire endpoint**: `portfolio.pnl-summary` (`GET /wallet/v2/pnl/summary`)
- **Official Birdeye reference**: [Wallet - PnL Summary](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/get-wallet-v2-pnl-summary)
- **Active mode & max calls**: All modes; max calls per run: 2
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `wallet: address`, `duration` (`7d` and `30d`), `pnl_method` (`wac` | `net_cash`), `position_scope: "duration_only"`.
- **Extracted fields & units**: USD realized/unrealized/total PnL, win rate, wins/losses, and trade counts in `data.metrics`.
- **Missing or failure behavior**: Recorded in `data.missing` if unavailable.

### 3-5 · `pnl-details`, `holdings`, `first-funded`

- **CLI operation & wire endpoint**: `portfolio.pnl-details` (`POST /wallet/v2/pnl/details`)
- **Official Birdeye reference**: [Wallet - PnL Details](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/post-wallet-v2-pnl-details)
- **Active mode & max calls**: Default (each controllable by its `--skip-*` flag); max calls per run: Up to 3 (`pnl-details` 30 CU, `holdings` 30 CU, `first-funded` 40 CU)
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `wallet: address` (`limit: 100` on positions and holdings; `--duration` on positions).
- **Extracted fields & units**: Per-token PnL rows, current net worth + priced-page weights, and funding provenance.
- **Missing or failure behavior**: Optional steps; partial failures preserve remaining profile sections.

### 6 · `trades`

- **CLI operation & wire endpoint**: `portfolio.trades` (`GET /trader/txs/seek_by_time`)
- **Official Birdeye reference**: [Trader - Trades Seek By Time](https://data.birdeye.so/docs/data-api/transactions/get-trader-txs-seek-by-time)
- **Active mode & max calls**: Default (omitted with `--skip-transactions`); max calls per run: 1
- **CU reservation**: 12 CU fixed *(upstream: Fixed: 12 CU)*
- **Request parameters**: `address`, `before_time: to`, `limit: 100` (Runner defaults `tx_type=swap`).
- **Extracted fields & units**: Up to 100 DEX swap records in reverse chronological order ending at `to` (not transfers).
- **Missing or failure behavior**: Does not enforce `from` as a lower bound; inspect each trade's `block_unix_time`.

### 7 · `net-worth-history`

- **CLI operation & wire endpoint**: `portfolio.net-worth-history` (`GET /wallet/v2/net-worth`)
- **Official Birdeye reference**: [Wallet - Net Worth Chart](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/get-wallet-v2-net-worth)
- **Active mode & max calls**: All modes; max calls per run: 1
- **CU reservation**: 50 CU fixed *(upstream: Fixed: 50 CU)*
- **Request parameters**: `wallet: address`, `time: "YYYY-MM-DD HH:mm:ss"` (UTC derived from `--to`), `count: 30` (Runner defaults `type=1d`, `direction=back`, `sort=desc`).
- **Extracted fields & units**: Up to 30 daily USD net-worth snapshots.
- **Missing or failure behavior**: Failure marks `data.status = "partial"` while keeping PnL and trade sections.

## Complete derivations and rules

**Decision rules: Balance-Sheet vs. Trading-PnL Separation and Cursor Scope Rules**

### 1. Net-worth accounting identity vs. trading PnL

Between two net-worth snapshots $\text{NW}(t_0)$ and $\text{NW}(t_1)$ from `/wallet/v2/net-worth`, total balance change decomposes into:

$$\Delta \text{NW} = \text{NW}(t_1) - \text{NW}(t_0) = \Pi_{\text{realized}} + \Delta \Pi_{\text{unrealized (all held assets)}} + \text{CF}_{\text{inbound transfers}} - \text{CF}_{\text{outbound transfers}}$$

Therefore $\Delta \text{NW} / \text{NW}(t_0)$ is **never** trading ROI: profit sweeping to a vault makes $\Delta \text{NW} < 0$ on a winning trader, while external SOL top-ups make $\Delta \text{NW} > 0$ on a losing trader. Compare $\Delta \text{NW}$ alongside `pnl7` and `pnl30` ($R_{7\text{d}}, R_{30\text{d}}$) to detect whether a wallet compounds profits or sweeps gains out.

### 2. Three distinct time scopes in one run

1. **Summaries (`pnl7`, `pnl30`)**: fixed overlapping 7-day and 30-day `duration_only` windows ending now.
2. **Positions (`pnl-details`)**: governed by `--duration` (default `30d`).
3. **Swaps (`trades`)**: `/trader/txs/seek_by_time` takes `before_time = to` and `limit = 100` with **no** `after_time = from` cutoff; quiet wallets may show swaps older than 30d, whereas high-frequency bots fill all 100 rows within minutes.

## Extended notes and edge cases

### Reconciling swap tape (`portfolio.trades`) with `pnl30`

When `pnl30.trades` is in the tens of thousands (as on automated bots), the 100-row `portfolio.trades` page covers only the latest slice before `--to`. Always check `pnl30.trades` alongside the earliest `block_unix_time` in `trades` before describing those 100 swaps as "this month's trades."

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
| `data.metrics[]` | `array` | Normalized `7d` and `30d` PnL summary rows plus priced-page `holdings` weights. |
| `data.sources[]` (`meta.operation === "portfolio.net-worth-history"`) | `object` | Up to 30 daily net-worth snapshots ending at `--to`. |
| `data.sources[]` (`meta.operation === "portfolio.trades"`) | `object` | Up to 100 recent DEX swaps before `--to` from `/trader/txs/seek_by_time`. |

## Companion files in this package

- [../SKILL.md](../SKILL.md): quick operational guide, mode matrix, and display template.
- [preflight.md](preflight.md): credential check, `--estimate-cu`, and `--max-cu` session budgeting.
- [presentation.md](presentation.md): unit, `null`-preservation, and window-isolation rules.
- [errors.md](errors.md): CLI exit codes, application error codes, and upstream HTTP statuses.
- [glossary.md](glossary.md): Birdeye Data terms, plan tiers, and metric definitions.
