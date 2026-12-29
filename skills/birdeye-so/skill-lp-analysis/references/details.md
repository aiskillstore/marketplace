<!-- Generated from src/workflows/skill-lp-analysis/definition.ts and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Liquidity Pool Analysis: API, Mathematical, and Field Reference

Companion reference for [../SKILL.md](../SKILL.md) (`skill-lp-analysis`).

## Official Birdeye API endpoints and CU pricing

All endpoint paths, parameters, and Compute Unit (CU) models below are verified against official Birdeye Data Services documentation:
- [What is Compute Unit Cost](https://data.birdeye.so/docs/guides/what-is-compute-unit-cost)
- [Dynamic Compute Unit Cost](https://data.birdeye.so/docs/guides/compute-unit-cost/dynamic-compute-unit-cost)
- [Error Handling](https://data.birdeye.so/docs/guides/error-handling)

| CLI operation | HTTP endpoint | Official Birdeye documentation | CLI reservation | Upstream Birdeye CU rule |
| --- | --- | --- | --- | --- |
| `token.markets` | `GET /defi/v2/markets` | [Token - All Market List](https://data.birdeye.so/docs/data-api/tokenmarket-list/get-defi-v2-markets) | 25 CU fixed | Fixed: 25 CU on endpoint page (20 CU in earlier CU summary table) |
| `market.pair-overview` | `GET /defi/v3/pair/overview/single` | [Pair - Pair Overview (Single)](https://data.birdeye.so/docs/data-api/stats/get-defi-v3-pair-overview-single) | 18 CU fixed | Fixed: 18 CU |
| `token.liquidity-history` | `GET /defi/v3/liquidity/history/token` | [Liquidity History - Token](https://data.birdeye.so/docs/data-api/price-ohlcv/get-defi-v3-liquidity-history-token) | Provisional 3x base (60 CU at 1m, 150 CU at 4h, 600 CU at 1D for count <= 100) | Dynamic-by-resolution: ceil(base * depth * lookback), base 20/50/200 CU (1m/4h/1D), depth x1 (<=100), lookback x1 (<1d), x1.5 (1-100d), x3 (>100d) |

## Step-by-step specification

### 1 · `markets`

- **CLI operation & wire endpoint**: `token.markets` (`GET /defi/v2/markets`)
- **Official Birdeye reference**: [Token - All Market List](https://data.birdeye.so/docs/data-api/tokenmarket-list/get-defi-v2-markets)
- **Active mode & max calls**: `core` & `full`; max calls per run: 1
- **CU reservation**: 25 CU fixed *(upstream: Fixed: 25 CU on endpoint page (20 CU in earlier CU summary table))*
- **Request parameters**: `address` (token mint), `sort_by: "liquidity"`, `sort_type: "desc"`, `limit: min(20, scanLimit)`.
- **Extracted fields & units**: `address` (pool), `source` (`dex`), `liquidity` (USD), `volume24h` (retained as `volume24hProvider` because upstream market-list docs do not guarantee USD units on that field), `total` (`providerTotalPools`).
- **Missing or failure behavior**: Empty pool list skips Step 2 with `No eligible subjects`.

### 2 · `pairs`

- **CLI operation & wire endpoint**: `market.pair-overview` (`GET /defi/v3/pair/overview/single`)
- **Official Birdeye reference**: [Pair - Pair Overview (Single)](https://data.birdeye.so/docs/data-api/stats/get-defi-v3-pair-overview-single)
- **Active mode & max calls**: `core` & `full`; max calls per run: `limit` (1..5, default 3)
- **CU reservation**: 18 CU fixed *(upstream: Fixed: 18 CU)*
- **Request parameters**: `address` = selected **pool** address from Step 1, `ui_amount_mode: "raw"`.
- **Extracted fields & units**: `liquidity` (`liquidityUsd`), `volume_24h` (`volume24hUsd`, verified USD), `trade_24h` (`trades24h`).
- **Missing or failure behavior**: Individual pair failures record in `data.missing` while preserving remaining pairs.

### 3 · `liquidity`

- **CLI operation & wire endpoint**: `token.liquidity-history` (`GET /defi/v3/liquidity/history/token`)
- **Official Birdeye reference**: [Liquidity History - Token](https://data.birdeye.so/docs/data-api/price-ohlcv/get-defi-v3-liquidity-history-token)
- **Active mode & max calls**: `full`; max calls per run: 1
- **CU reservation**: Provisional 3x base (60 CU at 1m, 150 CU at 4h, 600 CU at 1D for count <= 100) *(upstream: Dynamic-by-resolution: ceil(base * depth * lookback), base 20/50/200 CU (1m/4h/1D), depth x1 (<=100), lookback x1 (<1d), x1.5 (1-100d), x3 (>100d))*
- **Request parameters**: `address` (token mint), `resolution: "4h"`, `time: to`, `direction: "back"`, `count: min(100, ceil((to - from)/14400) + 1)`.
- **Extracted fields & units**: Filters returned items to `[from, to]`, sorts ascending, exposes `liquidityUsd` and `exitLiquidityUsd` (quote-side exit depth in USD), and computes `tokenLiquidityChangePct`.
- **Missing or failure behavior**: Fewer than 2 in-window snapshots leaves `tokenLiquidityChangePct: null`.

## Complete derivations and rules

**Decision rules: Fetched-Page Pool Share and Token Liquidity-Change Equations**

### 1. Fetched-page pool share (`pageSharePct`)

For fetched pools $i = 1, \dots, m$ ($m \le 20$) with non-null USD liquidity $L_i \ge 0$ and page sum $L_{\text{page}} = \sum_{i=1}^{m} L_i$:

$$\text{pageSharePct}_i = \begin{cases} \dfrac{L_i}{L_{\text{page}}} \times 100 & \text{if all } L_i \neq \text{null and } L_{\text{page}} > 0 \\[8pt] \text{null} & \text{otherwise} \end{cases}$$

Always compare $m$ (`observedPools`) against `providerTotalPools` (`data.total`): when $\texttt{providerTotalPools} > m$, `pageSharePct` is a share of the top-$m$ page, not $100\%$ of market liquidity.

### 2. Token aggregate liquidity change (`--depth full`)

Across sorted snapshots $(t_0, L_0, E_0), \dots, (t_{n-1}, L_{n-1}, E_{n-1})$ inside $[t_{\text{from}}, t_{\text{to}}]$ with $n \ge 2$ and $L_0 > 0$:

$$\text{tokenLiquidityChangePct} = \left(\frac{L_{n-1}}{L_0} - 1\right) \times 100$$

This time series belongs to the **token across all pools**, not an individual pool address.

## Extended notes and edge cases

### Why `volume24hProvider` (Step 1) and `volume24hUsd` (Step 2) are kept separate

On `/defi/v2/markets`, `volume24h` is returned without an explicit `_usd` suffix in the upstream schema, whereas `/defi/v3/pair/overview/single` explicitly defines `volume_24h` in USD (separate from `volume_24h_base` and `volume_24h_quote`). Quote verified USD pair volume from Step 2 (`Selected pair snapshots`), and treat Step 1's `volume24hProvider` as provider-unit context.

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
| `data.skillAnalysis.findings[0].summary` | `object` | `{ observedPools, providerTotalPools, observedLiquidityUsd, shareBasis, tokenLiquidityChangePct? }`. |
| `data.skillAnalysis.findings[0].tables[0]` | `object` | `Pool liquidity · fetched page` (`address`, `dex`, `liquidityUsd`, `pageSharePct`, `volume24hProvider`). |
| `data.skillAnalysis.findings[0].tables[1]` | `object` | `Selected pair snapshots` (`address`, `liquidityUsd`, `volume24hUsd`, `trades24h`). |
| `data.skillAnalysis.findings[0].tables[2]` | `object` (optional) | `Token aggregate liquidity history` (`time`, `liquidityUsd`, `exitLiquidityUsd`) in `--depth full`. |

## Companion files in this package

- [../SKILL.md](../SKILL.md): quick operational guide, mode matrix, and display template.
- [preflight.md](preflight.md): credential check, `--estimate-cu`, and `--max-cu` session budgeting.
- [presentation.md](presentation.md): unit, `null`-preservation, and window-isolation rules.
- [errors.md](errors.md): CLI exit codes, application error codes, and upstream HTTP statuses.
- [glossary.md](glossary.md): Birdeye Data terms, plan tiers, and metric definitions.
