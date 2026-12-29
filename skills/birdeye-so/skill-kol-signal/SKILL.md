---
name: skill-kol-signal
description: "Summarize KOL buying and selling on a Solana token over a bounded time window, returning buy and sell USD totals, net flow, a deterministic dominance label and optional sampled KOL wallets."
---

<!-- Generated from src/workflows/skill-kol-signal/definition.ts, packages/birdeye-skills/content/skill-content.json, and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# KOL Buy/Sell Signal

Queries Birdeye's Wallet Tags Tracker (/token/v1/wallet-tags-tracker) scoped exclusively to the kol tag for a Solana token mint across a bounded window, computes exact buy, sell, and net USD flow with a thresholded dominance label, and in full depth adds per-bucket KOL wallet samples (/token/v1/wallet-tags-tracker/details).

- **Runtime requirement**: Requires the separately installed `birdeye-cli` (Node.js >=22.16) and configured Birdeye credentials.
- **Executable CLI recipe**: `birdeye-cli case skill-kol-signal`
- **Supported chains**: `solana`

## Concept and core capabilities

Check whether Birdeye-labeled KOL wallets are net accumulating or dumping a Solana token during a specific time window without confusing social hype for actual on-chain flow. Core mode costs 30 CU (1 call) and aggregates dated buckets (default last 24h in `1h` buckets, configurable from `1m` to `1D` across any `--from/--to` range) into exact `buyUsd`, `sellUsd`, `netFlowUsd`, and a deterministic 5-state `observedSignal` against `--signal-threshold-usd` (default `$0`). Full mode (`--depth full`, 2 calls, 60 CU) adds per-bucket KOL wallet addresses, USD volumes, and buy/sell transaction counts.

### Core capabilities

- Aggregate dated buy and sell USD buckets exclusively for Birdeye's kol wallet cohort
- Classify net flow against --signal-threshold-usd into buy-dominant, sell-dominant, balanced, no-observed-activity or unknown
- Support custom Unix --from/--to windows and bucket resolutions from 1m to 1D (default 24h in 1h buckets)
- Add per-bucket KOL wallet activity and deduplicated sample wallet counts in full depth

## When to use and not for

### Use when

- "Are KOL wallets net buying or selling Solana token <TOKEN_MINT> over the last 24 hours?"
- "Which specific KOL wallets traded <TOKEN_MINT> today, and did they buy or dump?"
- "Measure KOL net USD flow on <TOKEN_MINT> in 15m buckets with a $5,000 noise threshold."

### Disambiguation

If the user asks 'what are KOLs doing on <TOKEN>?' without specifying whether they want wallet addresses or just aggregate net flow, note that `--depth full` costs only 60 CU (vs. 30 CU for `core`) and default CLI usage runs `--depth full --tracker-frame 1h`; if they ask for 'live KOL alerts,' clarify that this skill executes a single point-in-time historical query and does not subscribe or push alerts.

### Not for

- Continuous real-time monitoring, webhook subscriptions, or push alerts (runs once per invocation).
- Inspecting `smart_trader` current token balances and lifetime position PnL: use `skill-smart-money-holders`.
- Inspecting top-10 profitable traders regardless of KOL tag: use `skill-top-trader-analysis`.
- Profiling one specific KOL's entire Solana wallet across all tokens: use `skill-smart-money-profile` or `skill-wallet-analysis`.

## Preflight

1. Verify local CLI credentials before any live call: `birdeye-cli config show --short` (`birdeyeConfigured: true`).
2. Preview the exact step plan and CU reservation offline at 0 CU: `birdeye-cli case skill-kol-signal --address <SOLANA_ADDRESS> --depth full --tracker-frame 1h --short --estimate-cu`.
3. Choose the narrowest mode that answers the question and pass `--max-cu <CU_BUDGET>` (ask the user first if `estimatedCu` exceeds their budget).

See [references/preflight.md](references/preflight.md) for credential setup and multi-command `workflow create` session caps.

## Inputs

| Parameter | Required | Default | Allowed values and notes |
| --- | :---: | --- | --- |
| `--address` | Yes | None | Solana token address |
| `--from` | No | --to minus 1 days by default | Unix seconds; provide together with --to |
| `--to` | No | Current time | Unix seconds; provide together with --from |
| `--tracker-frame` | No | `1h` | 1m \| 5m \| 15m \| 30m \| 1h \| 4h \| 1D |
| `--signal-threshold-usd` | No | `0` | number, >= 0 |
| `--depth` | No | `core` | core \| full |
| `--scan-limit` | No | `50` | integer, >= 1, <= 50 |
| `--chain` | No | `solana` | solana |
| `--format` | No | `json` | json \| table \| interface \| plain \| ui |
| `--short` | No | `false` | Flag |
| `--estimate-cu` | No | `false` | Flag; preview without API calls |
| `--max-cu` | No | None | Nonnegative integer CU budget |

## Execution flow, modes, and cost

### Pipeline at a glance

| Step | Operation / endpoint | Input from | Extracts / computes | Feeds into | Mode | CU |
| --- | --- | --- | --- | --- | --- | ---: |
| 1 · `timeline` | `token.tags-tracker` (`GET /token/v1/wallet-tags-tracker`) | `--address` (Solana token mint), `tags=["kol"]`, `--from/--to` (default 24h), `--tracker-frame` (default `1h`), `include_tag_combinations=false` | Sorted in-window KOL `buyUsd` and `sellUsd` buckets -> aggregate `buyUsd`, `sellUsd`, `netFlowUsd`, `observedSignal` | `summary` & `Observed cohort activity buckets` table | `core` & `full` | 30 |
| 2 · `timeline-wallets` | `token.tags-tracker-details` (`GET /token/v1/wallet-tags-tracker/details`) | `--address`, `tags=["kol"]`, `--from/--to`, `--tracker-frame`, `limit_wallet=scanLimit` (1..50, default 20), `limit_bucket=100` | Per-bucket KOL `wallet`, `buyUsd`, `sellUsd`, `buyWalletTransactions`, `sellWalletTransactions`, and `observedUniqueWallets` | `Sampled wallet activity · per bucket` table | `full` (`--depth full`) | 30 |

- **Total CU by mode**: Core: 30 CU (1 call). Full: 60 CU (2 calls).
- **Stop rule**: `core` depth (`--depth core`, default schema value) stops after Step 1 (`timeline`, 30 CU). `full` depth (used in the recommended `--depth full --tracker-frame 1h` run command) runs both steps (60 CU).

### Modes and cost

| Mode | Max API calls | Planned CU | Evidence produced |
| --- | --- | --- | --- |
| `core` (`--depth core`) | 1 | 30 CU | Aggregate KOL `buyUsd`, `sellUsd`, `netFlowUsd`, `observedSignal`, and per-bucket USD totals. |
| `full` (`--depth full`, recommended) | 2 | 60 CU | Adds sampled KOL wallet addresses, per-bucket wallet buy/sell USD, tx counts, and `observedUniqueWallets`. |

### Mode by step matrix

| Step | `core` (30 CU) | `full` (60 CU, `--depth full`) | Consequence when skipped |
| --- | :---: | :---: | --- |
| 1 · `timeline` (`token.tags-tracker`) | ✅ | ✅ | Always runs; computes KOL buy/sell totals and `observedSignal`. |
| 2 · `timeline-wallets` (`token.tags-tracker-details`) | - | ✅ | Individual KOL wallet addresses and `observedUniqueWallets` are omitted (saves 30 CU). |

### Cost and budget

At 30 CU (`core`) or 60 CU (`full`), `skill-kol-signal` is one of the cheapest follow-up checks to pair with `skill-price-surge` or `skill-token-dd-score` inside a multi-command `--workflow` budget.

## How to run

1. **Estimate cost (0 API calls, 0 CU)**:
   ```bash
   birdeye-cli case skill-kol-signal --address <SOLANA_ADDRESS> --depth full --tracker-frame 1h --short --estimate-cu
   ```
2. **Confirm budget if needed**: when `estimatedCu` exceeds the user's explicit cap or switches into multi-subject hydration, state the call count and planned CU and confirm before spending credits.
3. **Execute with an explicit CU cap**:
   ```bash
   birdeye-cli case skill-kol-signal --address <SOLANA_ADDRESS> --depth full --tracker-frame 1h --short --max-cu <CU_BUDGET>
   ```
4. **Inspect or audit without re-fetching (0 CU)**:
   Review full untruncated evidence from the local SQLite store via `birdeye-cli history` or check session spend via `birdeye-cli usage` instead of repeating paid API calls.

Use `birdeye-cli case skill-kol-signal --help` from any directory to inspect all flags.

## Conclusion logic

**Decision rules: Bucketed KOL Net-Flow Summation and Threshold Classification (`token-data-v1`)**

### 1. Exact in-window bucket aggregation

Let $\mathcal{T}$ be the set of unique bucket timestamps $t \in [t_{\text{from}}, t_{\text{to}}]$ returned in `groups.tags.kol` (when `tags` is scoped exclusively to `["kol"]`). Duplicate timestamps are discarded and logged in `missing`. Using exact `BigNumber` arithmetic (returning `null` if any kept bucket has a `null` USD volume):

$$B = \sum_{t \in \mathcal{T}} \text{buyUsd}_t, \qquad S = \sum_{t \in \mathcal{T}} \text{sellUsd}_t, \qquad \text{Net} = B - S$$

### 2. Five-state threshold dominance rule ($\theta = \texttt{signalThresholdUsd} \ge 0$, default $0$)

$$\text{observedSignal} = \begin{cases} \texttt{unknown} & \text{Net} = \text{null} \\ \texttt{no-observed-activity} & B = 0 \land S = 0 \text{ (including } |\mathcal{T}| = 0 \text{ on a valid response)} \\ \texttt{buy-dominant} & \text{Net} > \theta \\ \texttt{sell-dominant} & \text{Net} < -\theta \\ \texttt{balanced} & |\text{Net}| \le \theta \land (B > 0 \lor S > 0) \end{cases}$$

Notice that with default $\theta = 0$, a tiny net edge (such as $+\$3.75\text{K}$ on $\$229\text{K}$ gross turnover) classifies as `buy-dominant`; set `--signal-threshold-usd` (for example `5000`) to require a meaningful dollar imbalance before calling a side dominant.

Full step-by-step contracts, edge-case derivations, and official Birdeye endpoint documentation live in [references/details.md](references/details.md).

## Output and presentation

### What the answer must contain

Read the JSON envelope in this order: `meta.coverage` and `data.status` (`"complete-for-requested-scope"` on exit code `0`, or `"partial"` on exit code `5` when any check or step is incomplete), `data.missing`, `data.skillAnalysis.findings` (or `data.rows` on Price Surge / `data.metrics`), and `meta.cu`.

- Report the token mint, window `[from, to]`, `bucketFrame`, `observedBuckets`, `buyUsd`, `sellUsd`, `netFlowUsd`, `observedSignal`, and `signalThresholdUsd` from `findings[0].summary`.
- Contextualize `netFlowUsd` against gross KOL turnover (`buyUsd + sellUsd`) and render key hourly/bucket rows from `Observed cohort activity buckets`.
- When `--depth full` ran, report `observedUniqueWallets` and top active KOL wallets from `Sampled wallet activity · per bucket` (noting that rows are bucket aggregates, not individual tx hashes).
- Report `timelineHasMore` / `pagination` truncation if true, `missing`, `meta.retrievedAt`, and `meta.cu`.

### Display template

Use this fixed section order:
1. **Signal headline**: token mint, window `[from, to]`, `bucketFrame`, `buyUsd`, `sellUsd`, `netFlowUsd`, and `observedSignal` (stating `signalThresholdUsd`).
2. **Bucketed KOL flow table**: `Bucket Start (UTC)`, `Buy USD`, `Sell USD`, `Net USD`.
3. **Sampled KOL wallets** *(omit when `--depth core`)*: `observedUniqueWallets` count and top wallet-bucket rows (`Wallet`, `Bucket`, `Buy USD`, `Sell USD`, `Buy/Sell Tx Counts`).
4. **Coverage and CU footer**: Birdeye-labeled `kol` cohort scope reminder, `pagination` (`hasMore`), `missing`, `meta.retrievedAt`, and `meta.cu` (30 or 60 CU).

### Worked example

Illustrative example command and condensed output (values below are documentation illustrations from `packages/birdeye-skills/content/skill-content.json`, not live market quotes):

```bash
birdeye-cli case skill-kol-signal --address pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn --depth full --tracker-frame 1h --short --max-cu 300
```

```text
PUMP (pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn) · KOL wallets, last 24h in 1h buckets
Bought $116.35K · sold $112.60K · net +$3.75K
Signal: buy-dominant
hour   bought    sold
05:00   $1.55K   $1.21K
06:00     $189     $198
07:00      $83      $98
```

**How to read this output**: Over 24 hourly buckets on PUMP, Birdeye-labeled KOL wallets bought $116.35K and sold $112.60K (`net +$3.75K`), yielding `buy-dominant` under the default `$0` threshold even though buying exceeded selling by only 3.2% of gross volume. Reporting both gross legs prevents overstating nearly balanced two-way KOL churn as strong accumulation.

## Rules and what this result does not prove

### Presentation rules

Follow [references/presentation.md](references/presentation.md) alongside these skill-specific rules:

- Pass a **Solana token mint** to `--address`, never a KOL's wallet address.
- Never fabricate transaction hashes from `Sampled wallet activity · per bucket`; each row aggregates a wallet's trades inside one time bucket.

### What this result does not prove

- `buy-dominant` KOL flow is not a buy signal or proof that KOLs still hold (they may have transferred tokens out to unlabeled wallets to sell).
- Only wallets tagged `kol` in Birdeye's registry are counted; undisclosed influencer or burner wallets are invisible to this tracker.
- `no-observed-activity` means zero indexed trades by Birdeye-labeled `kol` wallets in the window, not zero market volume.
- Current KOL token balances are not returned by `tags-tracker` (check `token.holder-profile` via `skill-top-holder-analysis --depth full` or `skill-token-dd-score` for snapshot `kol` holdings).

## Supported chains, limitations, and errors

Supported chains in this CLI: `solana`. Broader upstream Birdeye network coverage does not enable extra chains for this skill.

### Key limitations

- Birdeye-labeled KOL wallets only, not a market-wide feed
- Activity comes in time buckets, not single transactions

### Execution notes

- Provider labels describe observed cohorts, not verified identities. Holdings are a snapshot; a position's lifetime buy/sell totals are not activity in the requested timeline window.
- Timeline totals cover returned buckets. Bucket wallet counts cannot be added as unique wallets; detail pages cap wallets per bucket and may have more pages. Unsupported tokens and absent cohorts stay unavailable.
- Signal describes only returned KOL activity, not a recommendation or market-wide feed. Detail rows are time buckets, not individual transactions; no transaction hash is inferred.

Live requests require a Birdeye key with access to every requested endpoint; coverage may be incomplete. Plans fetch bounded pages, not complete populations. CU estimates exclude retries and are not confirmed billing. Skills perform research, not trading, continuous monitoring or copy-trade backtesting.

### Skill-specific errors

- `INVALID_INPUT` when only one of `--from` or `--to` is supplied: always provide both Unix timestamps together.
- Partial coverage (`timelineHasMore: true` or `timeline-wallets` `hasMore: true`): narrow `[from, to]` or coarsen `--tracker-frame` (for example `15m` -> `1h`, or `1h` -> `4h` on multi-day windows).

For exit codes (`0`, `2`, `3`, `4`, `5`), rate-limit handling, and ledger uncertainty reconciliation, read [references/errors.md](references/errors.md).

## Related skills and references

### Related skills

| Skill | When to switch |
| --- | --- |
| `skill-smart-money-holders` | Inspect `smart_trader` current holdings, position PnL, and dated flow on the same token. |
| `skill-smart-money-profile` | Profile an individual KOL wallet address discovered in `--depth full`. |
| `skill-token-dd-score` | Evaluate full 5-pillar token risk (which includes multi-cohort `token.money-flow` in Advanced mode). |

### References

| File | When to read |
| --- | --- |
| [references/details.md](references/details.md) | Read when verifying official Birdeye endpoint contracts, exact mathematical derivations, edge-case rules, or JSON output paths. |
| [references/preflight.md](references/preflight.md) | Read when setting up credentials, estimating CU, enforcing `--max-cu`, or sharing a multi-command `workflow create` budget. |
| [references/presentation.md](references/presentation.md) | Read when formatting percentages, missing/unknown fields, overlapping windows, or pagination disclosures. |
| [references/errors.md](references/errors.md) | Read when handling exit code `5` (`partial`), `CU_BUDGET_EXCEEDED`, `RATE_LIMIT`, or upstream HTTP errors. |
| [references/glossary.md](references/glossary.md) | Read when clarifying Birdeye terms (CU, BDS plan tiers, x402, cohort labels, authorities, and FDV). |

## API calls, cost and plan

<!-- Generated by scripts/sync.mjs from `birdeye-cli case --estimate-cu`; do not edit. -->

With default options and a sample input (`--address So11111111111111111111111111111111111111112`) this skill makes **1 request** for an estimated **30 CU**. Running it needs the **Lite** plan or higher (the most demanding call above). Options such as `--limit`, `--scan-limit` or `--depth` change the cost: always run `--estimate-cu` for the real inputs.

| Step | CLI operation | Birdeye route | Est. CU | Lowest plan |
| --- | --- | --- | --- | --- |
| 1 | `token.tags-tracker` | `GET /token/v1/wallet-tags-tracker` | 30 | Lite |

## Safety rules

- Before running, follow [references/preflight.md](references/preflight.md): CLI installed, key configured, plan covers the calls, estimate shown, budget approved.
- Never ask for, accept or store an API key, wallet private key or seed phrase in chat. The key stays in `BIRDEYE_API_KEY` or `birdeye-cli config init`.
- Read-only research: never place trades or present results as buy/sell advice.
- Do not spend CU above the approved `--max-cu`. If any payment would happen (for example x402 pay-per-request), state the price and get explicit confirmation first.
- Present results per [references/presentation.md](references/presentation.md); handle failures with [references/errors.md](references/errors.md); terms are in [references/glossary.md](references/glossary.md).
