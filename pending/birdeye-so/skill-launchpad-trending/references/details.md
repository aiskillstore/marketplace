<!-- Generated from src/workflows/skill-launchpad-trending/definition.ts and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Token Launchpad Trending: API, Mathematical, and Field Reference

Companion reference for [../SKILL.md](../SKILL.md) (`skill-launchpad-trending`).

## Official Birdeye API endpoints and CU pricing

All endpoint paths, parameters, and Compute Unit (CU) models below are verified against official Birdeye Data Services documentation:
- [What is Compute Unit Cost](https://data.birdeye.so/docs/guides/what-is-compute-unit-cost)
- [Dynamic Compute Unit Cost](https://data.birdeye.so/docs/guides/compute-unit-cost/dynamic-compute-unit-cost)
- [Error Handling](https://data.birdeye.so/docs/guides/error-handling)

| CLI operation | HTTP endpoint | Official Birdeye documentation | CLI reservation | Upstream Birdeye CU rule |
| --- | --- | --- | --- | --- |
| `market.meme-list` | `GET /defi/v3/token/meme/list` | [Meme Token - List](https://data.birdeye.so/docs/data-api/meme/get-defi-v3-token-meme-list) | 30 CU fixed | Fixed: 30 CU |
| `market.new-listings` | `GET /defi/v2/tokens/new_listing` | [Token - New Listing](https://data.birdeye.so/docs/data-api/tokenmarket-list/get-defi-v2-tokens-new-listing) | 25 CU fixed | Fixed: 25 CU |
| `token.meme-detail` | `GET /defi/v3/token/meme/detail/single` | [Meme Token Detail - Single](https://data.birdeye.so/docs/data-api/meme/get-defi-v3-token-meme-detail-single) | 15 CU fixed | Fixed: 15 CU |

## Step-by-step specification

### 1A · `candidates` (meme stages)

- **CLI operation & wire endpoint**: `market.meme-list` (`GET /defi/v3/token/meme/list`)
- **Official Birdeye reference**: [Meme Token - List](https://data.birdeye.so/docs/data-api/meme/get-defi-v3-token-meme-list)
- **Active mode & max calls**: `newly-created`, `near-graduation`, `graduated`; max calls per run: 1
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `source` (`all` | `pump_dot_fun` | `moonshot` | `raydium_launchlab` | `meteora_dynamic_bonding_curve`), `limit: scanLimit` (1..50), `sort_by: launchSort`, `sort_type: "desc"`, `graduated` boolean, creation/graduation Unix bounds, optional `min_liquidity` and `min_progress_percent`.
- **Extracted fields & units**: `data.items[]`: `address`, `symbol`, `price` (USD), `market_cap` (USD), `liquidity` (USD), `volume_24h_usd` (USD), and nested `meme_info.{source, graduated, progress_percent (0..100), creation_time, graduated_time}`.
- **Missing or failure behavior**: Failure or `has_more === true` appends an explicit item to `data.skillAnalysis.findings[0].missing`.

### 1B · `candidates` (`newly-listed`)

- **CLI operation & wire endpoint**: `market.new-listings` (`GET /defi/v2/tokens/new_listing`)
- **Official Birdeye reference**: [Token - New Listing](https://data.birdeye.so/docs/data-api/tokenmarket-list/get-defi-v2-tokens-new-listing)
- **Active mode & max calls**: `--stage newly-listed`; max calls per run: 1
- **CU reservation**: 25 CU fixed *(upstream: Fixed: 25 CU)*
- **Request parameters**: `time_to: to`, `limit: min(scanLimit, 20)`, `meme_platform_enabled: true`.
- **Extracted fields & units**: `data.items[]` filtered locally by `from <= liquidityAddedAt <= to`. Preserves provider listing order.
- **Missing or failure behavior**: Rows outside `[from, to]` are dropped before enrichment; if zero rows remain, Step 2 records `No eligible subjects` in `data.missing`.

### 2 · `launch-detail`

- **CLI operation & wire endpoint**: `token.meme-detail` (`GET /defi/v3/token/meme/detail/single`)
- **Official Birdeye reference**: [Meme Token Detail - Single](https://data.birdeye.so/docs/data-api/meme/get-defi-v3-token-meme-detail-single)
- **Active mode & max calls**: `--depth full`; max calls per run: 1..5 (`--limit`, default 3)
- **CU reservation**: 15 CU fixed *(upstream: Fixed: 15 CU)*
- **Request parameters**: `address` selected from Step 1 `candidates` in ranked order.
- **Extracted fields & units**: `meme_info` / root fields: `source`, `creator` (Solana wallet), `pool` (pool address), `graduated`, `progress_percent` (0..100).
- **Missing or failure behavior**: Per-token detail failures leave Step 1 candidate table intact and mark `data.status = "partial"`.

## Complete derivations and rules

**Decision rules: Deterministic Lifecycle Stage and Filter Mapping**

Stage selection maps directly to deterministic upstream and host filters over window $[t_{\text{from}}, t_{\text{to}}]$ (default last 24 hours):

| `--stage` | Endpoint | Lifecycle filter applied | Required / forbidden flags |
| --- | --- | --- | --- |
| `newly-created` (default) | `market.meme-list` | $\texttt{graduated} = \text{false}$, $t_{\text{from}} \le \texttt{creation\_time} \le t_{\text{to}}$ | Supports `--source`, `--min-liquidity`, `--launch-sort` |
| `near-graduation` | `market.meme-list` | $\texttt{graduated} = \text{false}$, $\texttt{progress\_percent} \ge P_{\min}$, creation time in $[t_{\text{from}}, t_{\text{to}}]$ | **Requires** `--min-progress` $P_{\min} \in (0, 100)$ |
| `graduated` | `market.meme-list` | $\texttt{graduated} = \text{true}$, $t_{\text{from}} \le \texttt{graduated\_time} \le t_{\text{to}}$ | Supports `--source`, `--min-liquidity`, `--launch-sort` |
| `newly-listed` | `market.new-listings` | Host filter: $t_{\text{from}} \le \texttt{liquidityAddedAt} \le t_{\text{to}}$ | **Requires** `--source all` and **no** `--min-liquidity` |

Passing security policy flags (`--exclude-freezeable`, `--max-top10-pct`) is rejected at preflight so launchpad discovery never silently implies contract screening.

## Extended notes and edge cases

### Lifecycle event distinction

1. **Creation (`creation_time`)**: mint initialization on the bonding-curve launchpad (`graduated = false`).
2. **Near-graduation (`progress_percent`)**: bonding-curve fill percentage $P \in (0, 100)$ satisfying $P \ge P_{\min}$ while still ungraduated.
3. **Graduation (`graduated_time`)**: migration from the bonding curve into an AMM pool (`graduated = true`).
4. **Listing (`liquidityAddedAt`)**: first DEX pool liquidity event indexed by `/defi/v2/tokens/new_listing`, which can occur for non-launchpad mints or re-seeded pools and does not equal mint creation time.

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
| `data.skillAnalysis.findings[0].summary` | `object` | `requestedStage`, `ranking`, `observedCandidates`, and `fetchedRows`. |
| `data.skillAnalysis.findings[0].tables[0]` | `object` | `Launch candidates` table with normalized `liquidityUsd`, `volume24hUsd`, `progressPct`, `graduated`, and `createdAt`. |
| `data.skillAnalysis.findings[0].tables[1]` | `object` (optional) | `Selected launch metadata` table (`creator`, `pool`, `progress_percent`) present in `--depth full`. |
| `data.skillAnalysis.findings[0].pagination` | `array` | Per-step `limit`, `offset`, and `hasMore` indicator. |

## Companion files in this package

- [../SKILL.md](../SKILL.md): quick operational guide, mode matrix, and display template.
- [preflight.md](preflight.md): credential check, `--estimate-cu`, and `--max-cu` session budgeting.
- [presentation.md](presentation.md): unit, `null`-preservation, and window-isolation rules.
- [errors.md](errors.md): CLI exit codes, application error codes, and upstream HTTP statuses.
- [glossary.md](glossary.md): Birdeye Data terms, plan tiers, and metric definitions.
