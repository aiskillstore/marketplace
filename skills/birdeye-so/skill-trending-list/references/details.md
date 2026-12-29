<!-- Generated from src/workflows/skill-trending-list/definition.ts and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Token Trending: API, Mathematical, and Field Reference

Companion reference for [../SKILL.md](../SKILL.md) (`skill-trending-list`).

## Official Birdeye API endpoints and CU pricing

All endpoint paths, parameters, and Compute Unit (CU) models below are verified against official Birdeye Data Services documentation:
- [What is Compute Unit Cost](https://data.birdeye.so/docs/guides/what-is-compute-unit-cost)
- [Dynamic Compute Unit Cost](https://data.birdeye.so/docs/guides/compute-unit-cost/dynamic-compute-unit-cost)
- [Error Handling](https://data.birdeye.so/docs/guides/error-handling)

| CLI operation | HTTP endpoint | Official Birdeye documentation | CLI reservation | Upstream Birdeye CU rule |
| --- | --- | --- | --- | --- |
| `market.token-list` | `GET /defi/v3/token/list` | [Token - List (V3)](https://data.birdeye.so/docs/data-api/tokenmarket-list/get-defi-v3-token-list) | 50 CU fixed | Fixed: 50 CU |
| `market.trending` | `GET /defi/token_trending` | [Token - Trending List](https://data.birdeye.so/docs/data-api/creation-trending/get-defi-token-trending) | 30 CU fixed | Fixed: 30 CU |

## Step-by-step specification

### 1A · `tokens`

- **CLI operation & wire endpoint**: `market.token-list` (`GET /defi/v3/token/list`)
- **Official Birdeye reference**: [Token - List (V3)](https://data.birdeye.so/docs/data-api/tokenmarket-list/get-defi-v3-token-list)
- **Active mode & max calls**: `--list-source v3-list` (default); max calls per run: 1
- **CU reservation**: 50 CU fixed *(upstream: Fixed: 50 CU)*
- **Request parameters**: `sort_by` (mapped from `--sort-by` and `--interval`), `sort_type: "desc"`, `limit: scanLimit` (1..50, default 50), `offset: 0`, optional `platform_name`.
- **Extracted fields & units**: `data.items[]`: `address`, `symbol`, `name`, `price` (USD), `liquidity` (USD), `market_cap` (USD), `fdv` (USD), `holder` (count), `volume_<interval>_usd` (USD), `price_change_<interval>_percent` (0..100 scale percentage points).
- **Missing or failure behavior**: If the call fails or returns empty, `meta.coverage` becomes `partial` (exit `5`) and `data.missing` records the error code.

### 1B · `trending`

- **CLI operation & wire endpoint**: `market.trending` (`GET /defi/token_trending`)
- **Official Birdeye reference**: [Token - Trending List](https://data.birdeye.so/docs/data-api/creation-trending/get-defi-token-trending)
- **Active mode & max calls**: `--list-source trending`; max calls per run: 1
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `interval` (`1h` | `4h` | `24h`), `sort_by` (`rank` | `volumeUSD` | `liquidity`), `sort_type` (`asc` for `rank`, `desc` otherwise), `limit: scanLimit` (1..50).
- **Extracted fields & units**: `data.tokens[]` / `data.items[]`: `rank` (1-based integer), `address`, `symbol`, `price` (USD), `liquidity` (USD), `volume24hUSD` / interval volume (USD), `price24hChangePercent` (%).
- **Missing or failure behavior**: Upstream failure marks `data.status = "partial"` and preserves ledger reservation status in `meta.cu`.

## Complete derivations and rules

**Decision rules: Deterministic Source Routing and Ranking**

The skill emits no synthetic score; it enforces source-sort compatibility and maps CLI sort keys to the exact provider wire fields for interval $I \in \{\text{1h}, \text{4h}, \text{24h}\}$:

- **`v3-list` wire sort mapping**:
  $$\text{sort\_by}_{\text{wire}} = \begin{cases} \texttt{volume\_}I\texttt{\_usd} & \text{if } \texttt{sortBy} = \texttt{volume} \\ \texttt{trade\_}I\texttt{\_count} & \text{if } \texttt{sortBy} = \texttt{trade\_count} \\ \texttt{sortBy} & \text{if } \texttt{sortBy} \in \{\texttt{liquidity}, \texttt{market\_cap}, \texttt{holder}\} \end{cases}$$
- **`trending` wire sort mapping**: `volume` maps to `volumeUSD` (descending), `liquidity` to `liquidity` (descending), and `rank` to `rank` (**ascending**, so rank $1$ appears first).
- **Hard validation rules** (exit code `2`, 0 CU):
  1. `listSource = "trending"` with `platform` set or `sortBy` $\notin \{\texttt{volume}, \texttt{liquidity}, \texttt{rank}\}$ is rejected.
  2. `listSource = "v3-list"` with `sortBy = "rank"` is rejected.

## Extended notes and edge cases

### Source and sort decision matrix

| `--list-source` | Allowed `--sort-by` | `--platform` allowed? | Sort direction | Wire endpoint |
| --- | --- | --- | --- | --- |
| `v3-list` (default) | `volume`, `liquidity`, `market_cap`, `holder`, `trade_count` | Yes (`platform_name`) | `desc` | `GET /defi/v3/token/list` (50 CU) |
| `trending` | `rank`, `volume`, `liquidity` | No (rejected at preflight) | `asc` for `rank`; `desc` for `volume`, `liquidity` | `GET /defi/token_trending` (30 CU) |

### Volume-to-liquidity ratio metric

For rows where both 24h USD volume $V_{24\text{h}}$ and point-in-time USD liquidity $L$ are positive, host metrics compute:

$$R_{V/L} = \frac{V_{24\text{h}}}{L}$$

Here $V_{24\text{h}}$ is a cumulative flow over 24 hours while $L$ is a retrieval-time snapshot. If $L \le 0$ or either value is `null`, the ratio stays `null`.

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
| `data.status` / `meta.coverage` | `"complete-for-requested-scope" \| "partial"` | Completeness of the requested single-page fetch (exit code `5` when `partial`). |
| `data.plan.steps[0]` | `object` | Resolved endpoint (`market.token-list` or `market.trending`), normalized query params, and `cost` (50 or 30 CU). |
| `data.sources[0].data.items` (or `.tokens`) | `array` | Ranked token records returned by Birdeye (truncated to 5 rows in stdout when `--short` is active). |
| `data.missing` | `array` | Uncompleted step details if the request failed or returned an empty dataset. |
| `meta.cu` | `object` | Local ledger CU reservation summary (`attempts`, `estimatedCu`, `uncertainCu`). |

## Companion files in this package

- [../SKILL.md](../SKILL.md): quick operational guide, mode matrix, and display template.
- [preflight.md](preflight.md): credential check, `--estimate-cu`, and `--max-cu` session budgeting.
- [presentation.md](presentation.md): unit, `null`-preservation, and window-isolation rules.
- [errors.md](errors.md): CLI exit codes, application error codes, and upstream HTTP statuses.
- [glossary.md](glossary.md): Birdeye Data terms, plan tiers, and metric definitions.
