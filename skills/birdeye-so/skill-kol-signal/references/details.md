<!-- Generated from src/workflows/skill-kol-signal/definition.ts and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# KOL Buy/Sell Signal: API, Mathematical, and Field Reference

Companion reference for [../SKILL.md](../SKILL.md) (`skill-kol-signal`).

## Official Birdeye API endpoints and CU pricing

All endpoint paths, parameters, and Compute Unit (CU) models below are verified against official Birdeye Data Services documentation:
- [What is Compute Unit Cost](https://data.birdeye.so/docs/guides/what-is-compute-unit-cost)
- [Dynamic Compute Unit Cost](https://data.birdeye.so/docs/guides/compute-unit-cost/dynamic-compute-unit-cost)
- [Error Handling](https://data.birdeye.so/docs/guides/error-handling)

| CLI operation | HTTP endpoint | Official Birdeye documentation | CLI reservation | Upstream Birdeye CU rule |
| --- | --- | --- | --- | --- |
| `token.tags-tracker` | `GET /token/v1/wallet-tags-tracker` | [Token - Wallet Tags Tracker](https://data.birdeye.so/docs/data-api/holder/get-token-v1-wallet-tags-tracker) | 30 CU fixed | Fixed: 30 CU |
| `token.tags-tracker-details` | `GET /token/v1/wallet-tags-tracker/details` | [Token - Wallet Tags Tracker Details](https://data.birdeye.so/docs/data-api/holder/get-token-v1-wallet-tags-tracker-details) | 30 CU fixed | Fixed: 30 CU |

## Step-by-step specification

### 1 · `timeline`

- **CLI operation & wire endpoint**: `token.tags-tracker` (`GET /token/v1/wallet-tags-tracker`)
- **Official Birdeye reference**: [Token - Wallet Tags Tracker](https://data.birdeye.so/docs/data-api/holder/get-token-v1-wallet-tags-tracker)
- **Active mode & max calls**: `core` & `full`; max calls per run: 1
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `token_address: address`, `tags: ["kol"]`, `time_from: from`, `time_to: to` (default 24h window), `time_frame: trackerFrame` (`1m` | `5m` | `15m` | `1h` | `2h` | `4h` | `8h` | `1D`, default `1h`), `include_tag_combinations: false`.
- **Extracted fields & units**: `observedBuckets`, `buyUsd`, `sellUsd`, `netFlowUsd` (USD), `observedSignal`, `signalThresholdUsd`, `timelineHasMore`.
- **Missing or failure behavior**: Missing or unscoped `groups.tags.kol` leaves `observedSignal = "unknown"` and appends `kol timeline unavailable or incompatible source tags` to `missing`.

### 2 · `timeline-wallets`

- **CLI operation & wire endpoint**: `token.tags-tracker-details` (`GET /token/v1/wallet-tags-tracker/details`)
- **Official Birdeye reference**: [Token - Wallet Tags Tracker Details](https://data.birdeye.so/docs/data-api/holder/get-token-v1-wallet-tags-tracker-details)
- **Active mode & max calls**: `full`; max calls per run: 1
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `token_address: address`, `tags: ["kol"]`, `time_from: from`, `time_to: to`, `time_frame: trackerFrame`, `limit_wallet: scanLimit` (1..50, default 20), `limit_bucket: 100`.
- **Extracted fields & units**: Per-bucket wallet rows (`time`, `wallet`, `buyUsd`, `sellUsd`, `buyWalletTransactions`, `sellWalletTransactions`) filtered to `w.tags.includes("kol")`, plus deduplicated `observedUniqueWallets`.
- **Missing or failure behavior**: `limit_bucket: 100` caps detailed buckets on fine resolutions (for example `1m` over 24h has 1,440 minutes); `pagination` and `missing` report `hasMore` truncation.

## Complete derivations and rules

**Decision rules: Bucketed KOL Net-Flow Summation and Threshold Classification (`token-data-v1`)**

### 1. Exact in-window bucket aggregation

Let $\mathcal{T}$ be the set of unique bucket timestamps $t \in [t_{\text{from}}, t_{\text{to}}]$ returned in `groups.tags.kol` (when `tags` is scoped exclusively to `["kol"]`). Duplicate timestamps are discarded and logged in `missing`. Using exact `BigNumber` arithmetic (returning `null` if any kept bucket has a `null` USD volume):

$$B = \sum_{t \in \mathcal{T}} \text{buyUsd}_t, \qquad S = \sum_{t \in \mathcal{T}} \text{sellUsd}_t, \qquad \text{Net} = B - S$$

### 2. Five-state threshold dominance rule ($\theta = \texttt{signalThresholdUsd} \ge 0$, default $0$)

$$\text{observedSignal} = \begin{cases} \texttt{unknown} & \text{Net} = \text{null} \\ \texttt{no-observed-activity} & B = 0 \land S = 0 \text{ (including } |\mathcal{T}| = 0 \text{ on a valid response)} \\ \texttt{buy-dominant} & \text{Net} > \theta \\ \texttt{sell-dominant} & \text{Net} < -\theta \\ \texttt{balanced} & |\text{Net}| \le \theta \land (B > 0 \lor S > 0) \end{cases}$$

Notice that with default $\theta = 0$, a tiny net edge (such as $+\$3.75\text{K}$ on $\$229\text{K}$ gross turnover) classifies as `buy-dominant`; set `--signal-threshold-usd` (for example `5000`) to require a meaningful dollar imbalance before calling a side dominant.

## Extended notes and edge cases

### Choosing `--tracker-frame` and `--signal-threshold-usd`

- **Bucket granularity**: over a 24-hour window, `1h` produces at most 24 buckets (well inside Step 2's `limit_bucket = 100`), whereas `5m` produces 288 buckets and `1m` produces 1,440 buckets (truncating Step 2 wallet details). Match `--tracker-frame` to window length so `(to - from) / frame_seconds <= 100` when full wallet detail coverage matters.
- **Gross turnover vs. net flow**: always report $B$ and $S$ alongside $\text{Net} = B - S$. Two-sided churn ($B = \$116.35\text{K}, S = \$112.60\text{K}, \text{Net} = +\$3.75\text{K}$) carries very different conviction from one-way accumulation ($B = \$116.35\text{K}, S = \$0$).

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
| `data.skillAnalysis.findings[0].summary` | `object` | `{ cohort: "kol", from, to, bucketFrame, observedBuckets, buyUsd, sellUsd, netFlowUsd, observedSignal, signalThresholdUsd, timelineHasMore, observedUniqueWallets? }`. |
| `data.skillAnalysis.findings[0].tables[0]` | `object` | `Observed cohort activity buckets` (`time`, `buyUsd`, `sellUsd`). |
| `data.skillAnalysis.findings[0].tables[1]` | `object` (optional) | `Sampled wallet activity · per bucket` (`time`, `wallet`, `buyUsd`, `sellUsd`, `buyWalletTransactions`, `sellWalletTransactions`) in `--depth full`. |

## Companion files in this package

- [../SKILL.md](../SKILL.md): quick operational guide, mode matrix, and display template.
- [preflight.md](preflight.md): credential check, `--estimate-cu`, and `--max-cu` session budgeting.
- [presentation.md](presentation.md): unit, `null`-preservation, and window-isolation rules.
- [errors.md](errors.md): CLI exit codes, application error codes, and upstream HTTP statuses.
- [glossary.md](glossary.md): Birdeye Data terms, plan tiers, and metric definitions.
