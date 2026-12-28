<!-- Generated from src/workflows/skill-wallet-analysis/definition.ts and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Wallet Analysis: API, Mathematical, and Field Reference

Companion reference for [../SKILL.md](../SKILL.md) (`skill-wallet-analysis`).

## Official Birdeye API endpoints and CU pricing

All endpoint paths, parameters, and Compute Unit (CU) models below are verified against official Birdeye Data Services documentation:
- [What is Compute Unit Cost](https://data.birdeye.so/docs/guides/what-is-compute-unit-cost)
- [Dynamic Compute Unit Cost](https://data.birdeye.so/docs/guides/compute-unit-cost/dynamic-compute-unit-cost)
- [Error Handling](https://data.birdeye.so/docs/guides/error-handling)

| CLI operation | HTTP endpoint | Official Birdeye documentation | CLI reservation | Upstream Birdeye CU rule |
| --- | --- | --- | --- | --- |
| `portfolio.pnl-summary` | `GET /wallet/v2/pnl/summary` | [Wallet - PnL Summary](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/get-wallet-v2-pnl-summary) | 30 CU fixed | Fixed: 30 CU |
| `portfolio.pnl-details` | `POST /wallet/v2/pnl/details` | [Wallet - PnL Details](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/post-wallet-v2-pnl-details) | 30 CU fixed | Fixed: 30 CU |
| `portfolio.holdings` | `GET /wallet/v2/current-net-worth` | [Wallet - Portfolio / Current Net Worth (V2)](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/get-wallet-v2-current-net-worth) | 30 CU fixed | Fixed: 30 CU |
| `portfolio.first-funded` | `POST /wallet/v2/tx/first-funded` | [Wallet - First Tx Funded](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/post-wallet-v2-tx-first-funded) | 40 CU (1 wallet per request) | Batch: ceil(40 * wallet_count^0.5) = 40 CU for 1 wallet |

## Step-by-step specification

### 1..w · `pnl-<interval>`

- **CLI operation & wire endpoint**: `portfolio.pnl-summary` (`GET /wallet/v2/pnl/summary`)
- **Official Birdeye reference**: [Wallet - PnL Summary](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/get-wallet-v2-pnl-summary)
- **Active mode & max calls**: All modes (`--intervals`, default `24h,7d,30d,90d,all`); max calls per run: 1..5
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `wallet: address`, `duration` per requested interval, `pnl_method: pnlMethod` (default `wac`), `position_scope: "duration_only"`.
- **Extracted fields & units**: Normalized rows in `data.metrics`: `realizedPnlUsd`, `unrealizedPnlUsd`, `totalPnlUsd`, `winRate` (`0..1` ratio or `%` per upstream), `wins`, `losses`, `trades`.
- **Missing or failure behavior**: Failed window is recorded in `data.missing` (`status: "partial"`) while other windows remain usable.

### w+1 · `pnl-details`

- **CLI operation & wire endpoint**: `portfolio.pnl-details` (`POST /wallet/v2/pnl/details`)
- **Official Birdeye reference**: [Wallet - PnL Details](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/post-wallet-v2-pnl-details)
- **Active mode & max calls**: Default (omitted with `--skip-positions`); max calls per run: 1
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `wallet: address`, `duration` (default `30d`), `pnl_method`, `position_scope: "duration_only"`, `limit: 100`.
- **Extracted fields & units**: Per-token PnL items in `data.sources` (truncated to 5 rows in stdout under `--short`).
- **Missing or failure behavior**: Failure marks `data.status = "partial"`.

### w+2 · `holdings`

- **CLI operation & wire endpoint**: `portfolio.holdings` (`GET /wallet/v2/current-net-worth`)
- **Official Birdeye reference**: [Wallet - Portfolio / Current Net Worth (V2)](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/get-wallet-v2-current-net-worth)
- **Active mode & max calls**: Default (omitted with `--skip-portfolio`); max calls per run: 1
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `wallet: address`, `limit: 100`.
- **Extracted fields & units**: Current wallet net worth and per-asset `valueUsd` + `observedWeightPct` (`coverage: "page"`).
- **Missing or failure behavior**: Unpriced illiquid tokens have `observedWeightPct: null`.

### w+3 · `first-funded` & w+4 · `transactions`

- **CLI operation & wire endpoint**: `portfolio.first-funded` (`POST /wallet/v2/tx/first-funded`)
- **Official Birdeye reference**: [Wallet - First Tx Funded](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/post-wallet-v2-tx-first-funded)
- **Active mode & max calls**: Default (omitted with `--skip-first-funded` / `--skip-transactions`); max calls per run: 1 + 1 (`portfolio.first-funded` 40 CU, `portfolio.transactions` 50 CU)
- **CU reservation**: 40 CU (1 wallet per request) *(upstream: Batch: ceil(40 * wallet_count^0.5) = 40 CU for 1 wallet)*
- **Request parameters**: `wallet: address` (`limit: 100` on `portfolio.transactions`).
- **Extracted fields & units**: Funding provenance and 100 most recent wallet transactions.
- **Missing or failure behavior**: Optional context; failures append to `data.missing`.

## Complete derivations and rules

**Decision rules: Nested-Window Non-Additivity and Fetched-Page Portfolio Weights**

### 1. Nested PnL horizon invariant

The five available `duration_only` windows satisfy strict set inclusion ending at retrieval time $t_{\text{now}}$:

$$[t_{\text{now}} - 24\text{h},\, t_{\text{now}}] \subset [t_{\text{now}} - 7\text{d},\, t_{\text{now}}] \subset [t_{\text{now}} - 30\text{d},\, t_{\text{now}}] \subset [t_{\text{now}} - 90\text{d},\, t_{\text{now}}] \subseteq \text{all}$$

Never add realized PnL or trade counts across windows ($R_{7\text{d}} + R_{30\text{d}}$ double-counts the last 7 days). To isolate an intermediate slice (such as days 8 to 30), take differences of cumulative realized dollar totals under the **same** `pnl_method`: $R_{8..30\text{d}} = R_{30\text{d}} - R_{7\text{d}}$. Note also that per-token `pnl-details` uses the single `--duration` flag (default `30d`), independent of `--intervals`.

### 2. Priced-page portfolio weight (`observedWeightPct`)

For the fetched `portfolio.holdings` page ($m \le 100$ assets) with priced USD values $V_i \ge 0$ and priced page sum $V_{\text{page}} = \sum_{j : V_j \neq \text{null}} V_j$:

$$\text{observedWeightPct}_i = \begin{cases} \dfrac{V_i}{V_{\text{page}}} \times 100 & \text{if } V_i \neq \text{null and } V_{\text{page}} > 0 \\[8pt] \text{null} & \text{otherwise} \end{cases}$$

## Extended notes and edge cases

### Why current net worth and PnL move independently

- `portfolio.holdings` (`GET /wallet/v2/current-net-worth`) measures point-in-time wallet asset balances priced in USD right now. Depositing 500 SOL into a wallet raises net worth immediately without generating any PnL, whereas withdrawing trading profits to a cold wallet lowers net worth while leaving historical realized PnL high.
- `position_scope = "duration_only"` restricts PnL calculations to positions opened/traded within the requested duration so legacy multi-year bags do not dominate short-window realized metrics.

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
| `data.metrics[]` (`operation: "portfolio.pnl-summary"`) | `array` | One normalized row per requested `--intervals` window with `duration`, `pnlMethod`, `realizedPnlUsd`, `unrealizedPnlUsd`, `totalPnlUsd`, `winRate`, `wins`, `losses`, `trades`. |
| `data.metrics[]` (`operation: "portfolio.holdings"`) | `array` | Priced assets on the fetched holdings page with `valueUsd` and `observedWeightPct`. |
| `data.sources[]` | `array` | Raw step responses for `pnl-*`, `pnl-details`, `holdings`, `first-funded`, and `transactions`. |

## Companion files in this package

- [../SKILL.md](../SKILL.md): quick operational guide, mode matrix, and display template.
- [preflight.md](preflight.md): credential check, `--estimate-cu`, and `--max-cu` session budgeting.
- [presentation.md](presentation.md): unit, `null`-preservation, and window-isolation rules.
- [errors.md](errors.md): CLI exit codes, application error codes, and upstream HTTP statuses.
- [glossary.md](glossary.md): Birdeye Data terms, plan tiers, and metric definitions.
