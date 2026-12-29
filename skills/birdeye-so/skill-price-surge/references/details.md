<!-- Generated from src/workflows/skill-price-surge/definition.ts and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Price Surge Screen: API, Mathematical, and Field Reference

Companion reference for [../SKILL.md](../SKILL.md) (`skill-price-surge`).

## Official Birdeye API endpoints and CU pricing

All endpoint paths, parameters, and Compute Unit (CU) models below are verified against official Birdeye Data Services documentation:
- [What is Compute Unit Cost](https://data.birdeye.so/docs/guides/what-is-compute-unit-cost)
- [Dynamic Compute Unit Cost](https://data.birdeye.so/docs/guides/compute-unit-cost/dynamic-compute-unit-cost)
- [Error Handling](https://data.birdeye.so/docs/guides/error-handling)

| CLI operation | HTTP endpoint | Official Birdeye documentation | CLI reservation | Upstream Birdeye CU rule |
| --- | --- | --- | --- | --- |
| `market.token-list` | `GET /defi/v3/token/list` | [Token - List (V3)](https://data.birdeye.so/docs/data-api/tokenmarket-list/get-defi-v3-token-list) | 50 CU fixed | Fixed: 50 CU |
| `token.security` | `GET /defi/token_security` | [Token - Security](https://data.birdeye.so/docs/data-api/security/get-defi-token-security) | 30 CU fixed | Fixed: 30 CU on live BDS endpoint docs (25 CU in earlier CU summary table) |
| `token.top-traders` | `GET /defi/v2/tokens/top_traders` | [Token - Top Traders](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/get-defi-v2-tokens-top-traders) | 30 CU fixed | Fixed: 30 CU |
| `token.holder-profile` | `GET /token/v1/holder-profile` | [Token - Holder Profile](https://data.birdeye.so/docs/data-api/holder/get-token-v1-holder-profile) | 30 CU fixed | Fixed: 30 CU |

## Step-by-step specification

### 1 · `tokens`

- **CLI operation & wire endpoint**: `market.token-list` (`GET /defi/v3/token/list`)
- **Official Birdeye reference**: [Token - List (V3)](https://data.birdeye.so/docs/data-api/tokenmarket-list/get-defi-v3-token-list)
- **Active mode & max calls**: All modes (`solana`, `bsc`, `base`, `ethereum`, `robinhood`); max calls per run: 1
- **CU reservation**: 50 CU fixed *(upstream: Fixed: 50 CU)*
- **Request parameters**: `sort_by` mapped to interval field (default `price_change_<interval>_percent`), `min_price_change_<interval>_percent` (default 50), `min_liquidity` (default 10000), `min_volume_<interval>_usd` (default 5000), optional market-cap/trade/holder/platform filters, `limit` (1..100, default 10), `offset` (default 0).
- **Extracted fields & units**: Market fields in USD, percentage change in percentage points, `buy_24h`/`sell_24h`/`trade_24h_count`/`unique_wallet_24h` as integers. Computes `liq_mcap_ratio` and `trades_per_wallet_24h`.
- **Missing or failure behavior**: Failure aborts hydration and returns `partial` (exit `5`). Missing Pass-1 inputs are listed in `row.missing_fields` rather than triggering false passes.

### 2 · `security`

- **CLI operation & wire endpoint**: `token.security` (`GET /defi/token_security`)
- **Official Birdeye reference**: [Token - Security](https://data.birdeye.so/docs/data-api/security/get-defi-token-security)
- **Active mode & max calls**: `--mode advanced --with-security`; max calls per run: `min(top, limit)`
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU on live BDS endpoint docs (25 CU in earlier CU summary table))*
- **Request parameters**: `address` on the selected `chain`.
- **Extracted fields & units**: `creatorPercentage` and `top10HolderPercent` multiplied by 100 once (`0..100%`). `transferFeeBasisPoints / 100` when `<= 10000` (`0%` when `transferFeeEnable === false`; opaque EVM tax strings stay `null`). EVM `lpHolders` requires 100..101% locked total with zero unlocked positive balances and distinct addresses to resolve `lp_locked = true`.
- **Missing or failure behavior**: Failed call appends to `data.missing`; `row.security`, `dev_hold_pct`, and `top10_holder_pct` remain `null`.

### 3 · `top_traders`

- **CLI operation & wire endpoint**: `token.top-traders` (`GET /defi/v2/tokens/top_traders`)
- **Official Birdeye reference**: [Token - Top Traders](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/get-defi-v2-tokens-top-traders)
- **Active mode & max calls**: `--mode advanced` (`top > 0`); max calls per run: `min(top, limit)`
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `time_frame` = surge interval (or `30m` fallback when interval is `1m` or `5m`), `sort_by: "volume"`, `sort_type: "desc"`, `limit: 10`, `offset: 0`.
- **Extracted fields & units**: Deduplicates `owner` wallets: `profitable_wallet_ratio` = `%` of sampled wallets with known `totalPnl > 0` (or `realizedPnl + unrealizedPnl > 0` when both exist). `kol_buyer_count` = count of sampled wallets tagged `kol` / `key_opinion_leader` / `influencer` with `tradeBuy > 0` (`null` when no KOL tags appear in the sample).
- **Missing or failure behavior**: Missing PnL or absence of KOL tags yields `null` (recorded in `row.missing_fields`), never `0`.

### 4 · `holder_profile`

- **CLI operation & wire endpoint**: `token.holder-profile` (`GET /token/v1/holder-profile`)
- **Official Birdeye reference**: [Token - Holder Profile](https://data.birdeye.so/docs/data-api/holder/get-token-v1-holder-profile)
- **Active mode & max calls**: `--mode advanced` on `solana` (unless `--no-holder-health`); max calls per run: `min(top, limit)`
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `token_address`, `interval: "1h"`.
- **Extracted fields & units**: `row.holder_tags[tag] = { holder_count, percent_of_supply }` (`percent_of_supply` is already `0..100%`).
- **Missing or failure behavior**: Skipped automatically on `bsc`, `base`, `ethereum`, and `robinhood` or with `--no-holder-health`.

## Complete derivations and rules

**Decision rules: Two-Pass Risk-Exclusion and Flagging**

### Pass 1: Token-list structural exclusions (all modes)

Computed on every scanned row from `/defi/v3/token/list`:

$$R_{\text{liq/mcap}} = \frac{\text{liquidity}}{\text{market\_cap}}, \qquad R_{\text{tpw}} = \frac{\text{trade\_24h\_count}}{\text{unique\_wallet\_24h}}$$

| Exclusion flag | Trigger condition |
| --- | --- |
| `stale_market_cap` | $\text{market\_cap} > 1.01 \times \text{fdv}$ |
| `no_liquidity` | $\text{liquidity} \le 0$ |
| `zero_holders_with_trades` | $\text{holder} = 0 \text{ and } \text{trade\_interval\_count} > 0$ |
| `thin_liquidity` | $R_{\text{liq/mcap}} < \texttt{max\_liq\_mcap\_ratio}$ (default $0.005$, i.e. **minimum** $0.5\%$ liquidity/mcap despite legacy flag name) |
| `honeypot_proxy` | $\text{buy\_24h} \ge 20 \text{ and } \text{sell\_24h} = 0$ |
| `wash_trade_proxy` | $R_{\text{tpw}} > \texttt{max\_trades\_per\_wallet}$ (default $150$), or $\text{unique\_wallet\_24h} = 0 \text{ with } \text{trade\_24h\_count} > 0$ |

### Pass 2: Advanced hydration exclusions and warning flags

- **Auto-exclusions**: `honeypot` ($\texttt{isHoneypot} = \text{true}$), `honeypot_tax` ($\text{transfer\_fee\_\%} \ge 90\%$), `rug_pull_risk` ($\texttt{lp\_locked} = \text{false}$ **and** any of mint active, freeze active, or `mutableMetadata = true`), plus caller caps `dev_hold_over_limit`, `top10_over_limit`, `low_kol_buyers`.
- **Warning-only flags** (kept in `data.rows`): `high_transfer_tax` ($10\% \le \text{fee} < 90\%$), `high_dev_hold` ($\ge 10\%$), `top10_concentration` ($\ge 50\%$).
- With `--no-auto-filter`, all rows stay in `data.rows` with `excluded: false` while preserving `risk_flags` and `exclusion_reasons`.

## Extended notes and edge cases

### Trader enrichment formulas

For the deduplicated trader sample $\mathcal{W}$ ($|\mathcal{W}| \le 10$) and the subset $\mathcal{W}_{\text{pnl}} \subseteq \mathcal{W}$ with known total PnL $\Pi_w$ (using $\texttt{totalPnl}$, or $\texttt{realizedPnl} + \texttt{unrealizedPnl}$ when both are finite):

$$\text{profitable\_wallet\_ratio} = \begin{cases} \dfrac{\left|\{w \in \mathcal{W}_{\text{pnl}} : \Pi_w > 0\}\right|}{|\mathcal{W}_{\text{pnl}}|} \times 100 & \text{if } |\mathcal{W}_{\text{pnl}}| > 0 \\[8pt] \text{null} & \text{if } |\mathcal{W}_{\text{pnl}}| = 0 \end{cases}$$

For the subset $\mathcal{W}_{\text{kol}} \subseteq \mathcal{W}$ carrying a KOL tag (`kol`, `key_opinion_leader`, `influencer`):

$$\text{kol\_buyer\_count} = \begin{cases} \left|\{w \in \mathcal{W}_{\text{kol}} : \texttt{tradeBuy}_w > 0\}\right| & \text{if } |\mathcal{W}_{\text{kol}}| > 0 \text{ and all } \texttt{tradeBuy}_w \text{ are known} \\ \text{null} & \text{otherwise} \end{cases}$$

### LP-lock verification rule (`lpLocked`)

1. If explicit boolean `lpLocked` or `lockInfo.isLocked` is present, use it.
2. Otherwise, inspect `lpHolders[]`:
   - If any row has `is_locked === false` with positive `balance` or `percent`, return `false`.
   - If `lpHolders` is non-empty, every address is valid and unique, every row has `is_locked === true`, and $100\% \le \sum_i (100 \cdot \texttt{percent}_i) \le 101\%$, return `true`.
   - Otherwise return `null` (partial locked lists never prove the remaining LP is locked).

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
| `data.rows[]` | `array` | Surviving (or `--no-auto-filter` retained) `SurgeRow` items with market metrics, `security`, `holder_tags`, `trader_sample`, `risk_flags`, `exclusion_reasons`, `hydration_status`, and `missing_fields`. |
| `data.dropped[]` | `array` | Excluded candidates with `{ symbol, address, reason, flags }`. |
| `data.n_scanned` / `n_rows` / `n_excluded` / `n_hydrated` | `integer` | Page scan count, kept count, dropped count, and count of rows with >=1 non-empty enrichment payload. |
| `data.cu_breakdown` | `string[]` | Compact per-step attempt tally such as `["token_list_v3=50", "security=30x3"]`. |

## Companion files in this package

- [../SKILL.md](../SKILL.md): quick operational guide, mode matrix, and display template.
- [preflight.md](preflight.md): credential check, `--estimate-cu`, and `--max-cu` session budgeting.
- [presentation.md](presentation.md): unit, `null`-preservation, and window-isolation rules.
- [errors.md](errors.md): CLI exit codes, application error codes, and upstream HTTP statuses.
- [glossary.md](glossary.md): Birdeye Data terms, plan tiers, and metric definitions.
- [internal-api.md](internal-api.md): standalone `birdeye-api` HTTP server contract and `X-API-KEY` header forwarding.
