<!-- Generated from src/workflows/skill-smart-money-leaderboard/definition.ts and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Smart Money Leaderboard: API, Mathematical, and Field Reference

Companion reference for [../SKILL.md](../SKILL.md) (`skill-smart-money-leaderboard`).

## Official Birdeye API endpoints and CU pricing

All endpoint paths, parameters, and Compute Unit (CU) models below are verified against official Birdeye Data Services documentation:
- [What is Compute Unit Cost](https://data.birdeye.so/docs/guides/what-is-compute-unit-cost)
- [Dynamic Compute Unit Cost](https://data.birdeye.so/docs/guides/compute-unit-cost/dynamic-compute-unit-cost)
- [Error Handling](https://data.birdeye.so/docs/guides/error-handling)

| CLI operation | HTTP endpoint | Official Birdeye documentation | CLI reservation | Upstream Birdeye CU rule |
| --- | --- | --- | --- | --- |
| `portfolio.pnl-summary` | `GET /wallet/v2/pnl/summary` | [Wallet - PnL Summary](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/get-wallet-v2-pnl-summary) | 30 CU fixed | Fixed: 30 CU |
| `portfolio.pnl-details` | `POST /wallet/v2/pnl/details` | [Wallet - PnL Details](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/post-wallet-v2-pnl-details) | 30 CU fixed | Fixed: 30 CU |

## Step-by-step specification

### 3i-2 & 3i-1 · `wallet-<i>-7d`, `wallet-<i>-30d`

- **CLI operation & wire endpoint**: `portfolio.pnl-summary` (`GET /wallet/v2/pnl/summary`)
- **Official Birdeye reference**: [Wallet - PnL Summary](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/get-wallet-v2-pnl-summary)
- **Active mode & max calls**: All modes ($2N$ calls); max calls per run: 2..20
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `wallet`, `duration` (`7d` and `30d`), `pnl_method` (default `wac`), `position_scope: "duration_only"`.
- **Extracted fields & units**: `pnl30` (`realized_profit_usd`), `wr30` (`0..1`), `wr7` (`0..1`), and `unique` (`counts.unique_tokens`).
- **Missing or failure behavior**: If a wallet had 0 closed trades (`W + L = 0`, so `win_rate` is `null`) in either `7d` or `30d`, it stays unranked (`rank: null`) at the end of `rows` and appends `Incomplete comparison: <wallet>` to `missing`.

### 3i · `wallet-<i>-positions`

- **CLI operation & wire endpoint**: `portfolio.pnl-details` (`POST /wallet/v2/pnl/details`)
- **Official Birdeye reference**: [Wallet - PnL Details](https://data.birdeye.so/docs/data-api/wallet-networth-pnl/post-wallet-v2-pnl-details)
- **Active mode & max calls**: All modes ($N$ calls); max calls per run: 1..10
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU)*
- **Request parameters**: `wallet`, `duration` (default `30d`), `pnl_method`, `position_scope: "duration_only"`, `limit: 100`.
- **Extracted fields & units**: Per-token PnL rows stored in `data.sources` for drill-down inspection.
- **Missing or failure behavior**: Position-page errors mark `data.status = "partial"` without altering summary-based `rankingScore`.

## Complete derivations and rules

**Scoring model: Relative Multi-Wallet Ranking Formula (`reference-ranking-corrected-v1`)**

### 1. Eligibility filter

Let $\mathcal{E} \subseteq \{1,\dots,N\}$ ($M = |\mathcal{E}|$) be the subset of supplied wallets whose `7d` and `30d` summaries share identical wallet, `pnl_method`, and `position_scope = "duration_only"`, and have finite $R_{30,i}$, $\text{WR}_{30,i} \in [0, 1]$, $\text{WR}_{7,i} \in [0, 1]$, and $U_i = \texttt{unique\_tokens}_{30,i} \ge 0$. Any wallet $k \notin \mathcal{E}$ receives `rank: null, rankingScore: null`.

### 2. Normalization primitives over $\mathcal{E}$ ($M \ge 1$)

- **Tie-averaged 30d realized PnL percentile** (higher $R_{30,i} \implies$ higher $P_i \in (0, 1]$):
  $$P_i = \frac{\left|\{j \in \mathcal{E} : R_{30,j} < R_{30,i}\}\right| + \tfrac{1}{2}\left(\left|\{j \in \mathcal{E} : R_{30,j} = R_{30,i}\}\right| + 1\right)}{M}$$
- **Min-max feature scaling** (neutral $0.5$ when all eligible peers tie):
  $$\operatorname{minmax}(x_i, \mathbf{x}) = \begin{cases} 0.5 & \max_{j \in \mathcal{E}} x_j = \min_{j \in \mathcal{E}} x_j \\[6pt] \dfrac{x_i - \min_{j \in \mathcal{E}} x_j}{\max_{j \in \mathcal{E}} x_j - \min_{j \in \mathcal{E}} x_j} & \text{otherwise} \end{cases}$$
- **Clamped 7d-vs-30d win-rate momentum**:
  $$\Delta \text{WR}_i = \min\!\bigl(\max(\text{WR}_{7,i} - \text{WR}_{30,i},\, -0.5),\, 0.5\bigr)$$

### 3. Composite relative ranking score and tie-break order

$$\text{rankingScore}_i = \operatorname{round}_2\!\Bigl(100 \cdot \bigl(0.40\,\text{WR}_{30,i} + 0.40\,P_i + 0.10\,\operatorname{minmax}(U_i, \mathbf{U}) + 0.10\,\operatorname{minmax}(\Delta\text{WR}_i, \Delta\mathbf{WR})\bigr)\Bigr)$$

Eligible wallets are sorted by descending `rankingScore` (breaking ties by descending $R_{30,i}$) and assigned $\text{rank} = 1, \dots, M$.

## Extended notes and edge cases

### Why `rankingScore` is cohort-relative (not comparable across separate runs)

When $M = 1$ (a single eligible wallet), $P_1 = (0 + 1)/1 = 1.0$, $\operatorname{minmax}(U_1) = 0.5$, and $\operatorname{minmax}(\Delta\text{WR}_1) = 0.5$, yielding $\text{rankingScore}_1 = 100(0.40\,\text{WR}_{30,1} + 0.40 + 0.05 + 0.05) = 50 + 40\,\text{WR}_{30,1}$ even if $R_{30,1} < 0$. Adding or removing a wallet from `--wallets` shifts $P_i$ and the min-max bounds for every peer. Use `skill-wallet-score` whenever you need a cohort-independent absolute 0-100 quality threshold.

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
| `data.skillAnalysis.findings[0].rows[]` | `array` | Ordered leaderboard rows `{ rank (1..M \| null), wallet, pnl30, wr30 (0..1), wr7 (0..1), unique, rankingScore (0..100 \| null), sourceIds }`. |
| `data.skillAnalysis.findings[0].missing` | `string[]` | `Incomplete comparison: <wallet>` entries for any unranked addresses. |
| `data.metrics[]` | `array` | Per-wallet `7d` and `30d` normalized PnL summary rows (including `unrealizedPnlUsd` and `totalPnlUsd`). |

## Companion files in this package

- [../SKILL.md](../SKILL.md): quick operational guide, mode matrix, and display template.
- [preflight.md](preflight.md): credential check, `--estimate-cu`, and `--max-cu` session budgeting.
- [presentation.md](presentation.md): unit, `null`-preservation, and window-isolation rules.
- [errors.md](errors.md): CLI exit codes, application error codes, and upstream HTTP statuses.
- [glossary.md](glossary.md): Birdeye Data terms, plan tiers, and metric definitions.
