---
name: skill-smart-money-holders
description: "Inspect Birdeye-labeled smart traders holding a Solana token, returning each wallet's balance, supply share, position PnL and lifetime buy/sell volume, plus an optional bucketed activity timeline."
---

<!-- Generated from src/workflows/skill-smart-money-holders/definition.ts, packages/birdeye-skills/content/skill-content.json, and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Smart Money Holder Analysis

Takes a Solana token mint (--address), reads smart_trader cohort supply exposure (/token/v1/holder-profile) and up to 50 individual smart_trader positions (/token/v1/holder-positions), and in full depth adds bucketed smart_trader buy/sell USD timeline and sampled active wallets.

- **Runtime requirement**: Requires the separately installed `birdeye-cli` (Node.js >=22.16) and configured Birdeye credentials.
- **Executable CLI recipe**: `birdeye-cli case skill-smart-money-holders`
- **Supported chains**: `solana`

## Concept and core capabilities

Answer two distinct token-centric smart-money questions without mixing their time scopes: (1) *Who holds right now?* Core mode (2 calls, 60 CU) fetches total `smart_trader` holder count and supply share plus up to 50 individual `smart_trader` positions (excluding zero-balance exited wallets unless `--include-exited` is passed), alongside each wallet's lifetime buy/sell USD and position PnL on this token. (2) *Were smart traders net buyers or sellers during a bounded window?* Full mode (`--depth full`, 4 calls, 120 CU) adds `token.tags-tracker` and `token.tags-tracker-details` across `--from/--to` (default last 24h in `1h` buckets) and classifies net USD flow.

### Core capabilities

- Read smart_trader cohort count and total supply share alongside up to 50 individual labeled positions
- Exclude zero-balance exited wallets by default, with --include-exited available to inspect former holders
- Add bucketed smart_trader buy/sell USD flow, net dominance label and deduplicated wallet samples in full depth
- Keep current holdings and lifetime position totals separate from activity within the requested timeline window

## When to use and not for

### Use when

- "Are Birdeye-labeled smart traders currently holding Solana token <TOKEN_MINT>, and how much supply do they own?"
- "Show the top smart-money positions in <TOKEN_MINT>, including each wallet's position PnL."
- "Include smart-trader wallets that already exited <TOKEN_MINT> (`--include-exited`)."
- "Were smart traders net buying or selling <TOKEN_MINT> over the last 24 hours?"

### Disambiguation

Remember that `--address` on `skill-smart-money-holders` is a **token mint**, not a wallet! If the user supplies a wallet address, route to `skill-smart-money-profile` or `skill-wallet-analysis`; if they ask about smart traders on a token without specifying whether they need recent hourly buy/sell flow, ask: 'Core current holdings costs 60 CU (`--depth core`) and adding the 24h buy/sell timeline costs 120 CU (`--depth full`); which depth do you prefer?'

### Not for

- Profiling a wallet address (subject here is a Solana **token** mint): use `skill-smart-money-profile` or `skill-wallet-score`.
- Measuring KOL cohort buy/sell pressure on a token: use `skill-kol-signal`.
- Inspecting overall top-10/top-50 holders regardless of smart-trader tag: use `skill-top-holder-analysis`.
- Discovering smart-money tokens across the market without a token address: use `skill-smart-wallets`.

## Preflight

1. Verify local CLI credentials before any live call: `birdeye-cli config show --short` (`birdeyeConfigured: true`).
2. Preview the exact step plan and CU reservation offline at 0 CU: `birdeye-cli case skill-smart-money-holders --address <SOLANA_ADDRESS> --scan-limit 10 --short --estimate-cu`.
3. Choose the narrowest mode that answers the question and pass `--max-cu <CU_BUDGET>` (ask the user first if `estimatedCu` exceeds their budget).

See [references/preflight.md](references/preflight.md) for credential setup and multi-command `workflow create` session caps.

## Inputs

| Parameter | Required | Default | Allowed values and notes |
| --- | :---: | --- | --- |
| `--address` | Yes | None | Solana token address |
| `--scan-limit` | No | `50` | integer, >= 1, <= 50 |
| `--include-exited` | No | `false` | Flag |
| `--depth` | No | `core` | core \| full |
| `--from` | No | --to minus 1 days by default | Unix seconds; provide together with --to |
| `--to` | No | Current time | Unix seconds; provide together with --from |
| `--tracker-frame` | No | `1h` | 1m \| 5m \| 15m \| 30m \| 1h \| 4h \| 1D |
| `--chain` | No | `solana` | solana |
| `--format` | No | `json` | json \| table \| interface \| plain \| ui |
| `--short` | No | `false` | Flag |
| `--estimate-cu` | No | `false` | Flag; preview without API calls |
| `--max-cu` | No | None | Nonnegative integer CU budget |

## Execution flow, modes, and cost

### Pipeline at a glance

| Step | Operation / endpoint | Input from | Extracts / computes | Feeds into | Mode | CU |
| --- | --- | --- | --- | --- | --- | ---: |
| 1 · `profile` | `token.holder-profile` (`GET /token/v1/holder-profile`) | `--address` (Solana token mint) | `smart_trader` cohort `holder_count` and `percent_of_supply` (`0..100%`) | `summary.{cohortHolders, cohortSupplyPct}` | `core` & `full` | 30 |
| 2 · `positions` | `token.holder-positions` (`GET /token/v1/holder-positions`) | `--address`, `labels=["smart_trader"]`, `include_zero_balance=includeExited` (default `false`), `limit=scanLimit` (1..50) | Up to 50 `smart_trader` wallets: `holdingTokens`, `supplyPct`, `positionPnlUsd`, `lifetimeBuyUsd`, `lifetimeSellUsd`, `firstTradeAt` | `Smart-trader positions · current holdings and lifetime activity` table | `core` & `full` | 30 |
| 3 · `timeline` | `token.tags-tracker` (`GET /token/v1/wallet-tags-tracker`) | `--address`, `tags=["smart_trader"]`, `--from/--to` (default 24h), `--tracker-frame` (default `1h`), `include_tag_combinations=false` | In-window buy/sell USD buckets -> `buyUsd`, `sellUsd`, `netFlowUsd`, and `observedSignal` dominance label | `Observed cohort activity buckets` table & `summary.observedSignal` | `full` (`--depth full`) | 30 |
| 4 · `timeline-wallets` | `token.tags-tracker-details` (`GET /token/v1/wallet-tags-tracker/details`) | `--address`, `tags=["smart_trader"]`, `--from/--to`, `--tracker-frame`, `limit_wallet=scanLimit`, `limit_bucket=100` | Sampled per-bucket `smart_trader` wallet buys/sells and `observedUniqueWallets` | `Sampled wallet activity · per bucket` table | `full` (`--depth full`) | 30 |

- **Total CU by mode**: Core: 60 CU (2 calls × 30 CU). Full: 120 CU (4 calls × 30 CU).
- **Stop rule**: `core` depth (`--depth core`, default) stops after Step 2 (`positions`, 60 CU). `full` depth runs all 4 steps (120 CU).

### Modes and cost

| Mode | Max API calls | Planned CU | Evidence produced |
| --- | --- | --- | --- |
| `core` (`--depth core`, default) | 2 | 60 CU | Aggregate `smart_trader` holder count & supply % + up to 50 active smart-trader positions (or active + exited with `--include-exited`). |
| `full` (`--depth full`) | 4 | 120 CU | Adds dated `smart_trader` buy/sell USD buckets, net-flow dominance classification, and per-bucket sampled wallet activity. |

### Mode by step matrix

| Step | `core` (60 CU, default) | `full` (120 CU, `--depth full`) | Consequence when skipped |
| --- | :---: | :---: | --- |
| 1 · `profile` (`token.holder-profile`) | ✅ | ✅ | Always runs; reads cohort-wide `smart_trader` holder count and supply share. |
| 2 · `positions` (`token.holder-positions`) | ✅ | ✅ | Always runs; lists up to `--scan-limit` (`1..50`) `smart_trader` positions. |
| 3 · `timeline` (`token.tags-tracker`) | - | ✅ | Windowed `buyUsd`, `sellUsd`, `netFlowUsd`, and `observedSignal` are omitted (saves 30 CU). |
| 4 · `timeline-wallets` (`token.tags-tracker-details`) | - | ✅ | Per-bucket active `smart_trader` wallet sample is omitted (saves 30 CU). |

### Cost and budget

Increasing `--scan-limit` from `10` up to `50` costs 0 extra CU in both `core` (60 CU) and `full` (120 CU). Note that passing `--from/--to` without `--depth full` fails preflight so users never think a core snapshot was filtered by historical timestamps.

## How to run

1. **Estimate cost (0 API calls, 0 CU)**:
   ```bash
   birdeye-cli case skill-smart-money-holders --address <SOLANA_ADDRESS> --scan-limit 10 --short --estimate-cu
   ```
2. **Confirm budget if needed**: when `estimatedCu` exceeds the user's explicit cap or switches into multi-subject hydration, state the call count and planned CU and confirm before spending credits.
3. **Execute with an explicit CU cap**:
   ```bash
   birdeye-cli case skill-smart-money-holders --address <SOLANA_ADDRESS> --scan-limit 10 --short --max-cu <CU_BUDGET>
   ```
4. **Inspect or audit without re-fetching (0 CU)**:
   Review full untruncated evidence from the local SQLite store via `birdeye-cli history` or check session spend via `birdeye-cli usage` instead of repeating paid API calls.

Use `birdeye-cli case skill-smart-money-holders --help` from any directory to inspect all flags.

## Conclusion logic

**Decision rules: Snapshot-vs-Timeline Scope Isolation and Cohort Net-Flow Dominance**

### 1. Current holder filter and lifetime-vs-window separation

In Step 2 (`positions`), let $h_w = \texttt{hold\_amount}_w$. When `--include-exited` is `false` (default), only rows with known $h_w > 0$ are kept; rows with $h_w = \text{null}$ are excluded and flagged in `missing`. In `positions`, `lifetimeBuyUsd` and `lifetimeSellUsd` span the wallet's **entire history** on this token, whereas `timeline` (`--depth full`) sums strictly over deduplicated buckets $t \in [t_{\text{from}}, t_{\text{to}}]$:

$$B = \sum_{t \in \mathcal{T}} \text{buyUsd}_t, \qquad S = \sum_{t \in \mathcal{T}} \text{sellUsd}_t, \qquad \text{Net} = B - S$$

### 2. Net-flow dominance classification ($\theta = 0$ USD default on smart-money holders)

$$\text{observedSignal} = \begin{cases} \texttt{unknown} & \text{Net} = \text{null (missing or improperly scoped timeline)} \\ \texttt{no-observed-activity} & B = 0 \land S = 0 \\ \texttt{buy-dominant} & \text{Net} > \theta \\ \texttt{sell-dominant} & \text{Net} < -\theta \\ \texttt{balanced} & |\text{Net}| \le \theta \end{cases}$$

Full step-by-step contracts, edge-case derivations, and official Birdeye endpoint documentation live in [references/details.md](references/details.md).

## Output and presentation

### What the answer must contain

Read the JSON envelope in this order: `meta.coverage` and `data.status` (`"complete-for-requested-scope"` on exit code `0`, or `"partial"` on exit code `5` when any check or step is incomplete), `data.missing`, `data.skillAnalysis.findings` (or `data.rows` on Price Surge / `data.metrics`), and `meta.cu`.

- Report `cohortHolders`, `cohortSupplyPct`, `observedPositions`, and `includeExited` from `data.skillAnalysis.findings[0].summary`.
- Present the `Smart-trader positions` table (`wallet`, `holdingTokens`, `supplyPct`, `positionPnlUsd`, `lifetimeBuyUsd`, `lifetimeSellUsd`), labeling buy/sell totals as lifetime on this token.
- When `--depth full` ran, report the timeline window `[from, to]`, `bucketFrame`, `buyUsd`, `sellUsd`, `netFlowUsd`, `observedSignal`, and `observedUniqueWallets` across sampled buckets.
- Disclose `pagination` (`hasMore` when `cohortHolders > scanLimit`), `missing` items, `meta.retrievedAt`, and `meta.cu`.

### Display template

Use this fixed section order:
1. **Cohort snapshot**: token mint, total `smart_trader` holders, aggregate `cohortSupplyPct`, `observedPositions` (active-only vs. `includeExited`), and `meta.retrievedAt`.
2. **Smart-trader positions table**: `Wallet`, `Holding (Tokens)`, `Supply %`, `Position PnL (USD)`, `Lifetime Buy (USD)`, `Lifetime Sell (USD)`.
3. **Windowed smart-trader flow** *(omit when `--depth core`)*: window `[from, to]`, `bucketFrame`, `buyUsd`, `sellUsd`, `netFlowUsd`, `observedSignal`, and top active wallets per bucket.
4. **Coverage and CU footer**: `pagination` (`hasMore`), `missing`, and `meta.cu` (60 or 120 CU).

### Worked example

Illustrative example command and condensed output (values below are documentation illustrations from `packages/birdeye-skills/content/skill-content.json`, not live market quotes):

```bash
birdeye-cli case skill-smart-money-holders --address pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn --scan-limit 10 --short --max-cu 300
```

```text
PUMP (pumpCm...Dfn) · 2,167 smart traders hold 0.33% of supply
wallet                                        supply   position PnL
GNRgBxkRFnyLYUTX8DSs3SM3Wm4jYSHQn6JQQVXapoRc  0.025%   +$404.31K
ECUa5EfrNgNPAp4SsjZyf6qhS1rvQE14wvLBurYBctfw  0.025%   +$553.18K
HYcLuHtcXYFQNYzTsh3gfBYdDtgULdcAQUdHbB5J31h8  0.024%    -$32.42K
Last 24h: bought $2.00M, sold $951.45K, net +$1.04M -> buy-dominant
```

**How to read this output**: Across PUMP, 2,167 Birdeye-labeled smart traders hold 0.33% of total supply; the top two sampled positions hold 0.025% each with +$404K and +$553K in token PnL, and full-depth 24h flow recorded $2.00M bought vs. $951.45K sold (`net +$1.04M -> buy-dominant`). Notice how modest supply ownership (0.33%) can coexist with significant recent net buying.

## Rules and what this result does not prove

### Presentation rules

Follow [references/presentation.md](references/presentation.md) alongside these skill-specific rules:

- Always pass a **Solana token mint** to `--address`, never a wallet address.
- Add `--depth full` whenever passing `--from/--to` or `--tracker-frame` (`core` rejects historical time flags).

### What this result does not prove

- Presence of `smart_trader` holders does not prove they bought recently (unless verified via `--depth full` or `firstTradeAt`) or that they will not dump next block.
- `smart_trader` is an algorithmic Birdeye cohort label, not a verified fund or identity.
- A 10- to 50-row `positions` page is a bounded sample when `cohortHolders` numbers in the hundreds or thousands.
- Positive `positionPnlUsd` can reflect tokens received via transfer rather than DEX purchases if `lifetimeBuyUsd` is near zero.

## Supported chains, limitations, and errors

Supported chains in this CLI: `solana`. Broader upstream Birdeye network coverage does not enable extra chains for this skill.

### Key limitations

- Up to 50 smart-trader positions per run
- Labels are observed cohorts, not verified identities

### Execution notes

- Provider labels describe observed cohorts, not verified identities. Holdings are a snapshot; a position's lifetime buy/sell totals are not activity in the requested timeline window.
- Timeline totals cover returned buckets. Bucket wallet counts cannot be added as unique wallets; detail pages cap wallets per bucket and may have more pages. Unsupported tokens and absent cohorts stay unavailable.

Live requests require a Birdeye key with access to every requested endpoint; coverage may be incomplete. Plans fetch bounded pages, not complete populations. CU estimates exclude retries and are not confirmed billing. Skills perform research, not trading, continuous monitoring or copy-trade backtesting.

### Skill-specific errors

- `INVALID_INPUT` (`Historical from/to applies to full depth only`): add `--depth full` when supplying `--from` and `--to`, or omit `--from/--to` for a 60-CU `core` snapshot.
- Wallet address passed by mistake to `--address`: returns `0` holders / empty cohort data; use `skill-smart-money-profile` for wallet addresses.

For exit codes (`0`, `2`, `3`, `4`, `5`), rate-limit handling, and ledger uncertainty reconciliation, read [references/errors.md](references/errors.md).

## Related skills and references

### Related skills

| Skill | When to switch |
| --- | --- |
| `skill-kol-signal` | Measure dated buy/sell net flow for Birdeye's `kol` cohort on the same token (30-60 CU). |
| `skill-smart-money-profile` | Deep-dive one specific `smart_trader` wallet address surfaced in the positions table. |
| `skill-top-holder-analysis` | Check whether unlabeled whales, snipers, or bundlers dwarf the `smart_trader` supply share. |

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

With default options and a sample input (`--address So11111111111111111111111111111111111111112`) this skill makes **2 requests** for an estimated **60 CU**. Running it needs the **Standard** plan or higher (the most demanding call above). Options such as `--limit`, `--scan-limit` or `--depth` change the cost: always run `--estimate-cu` for the real inputs.

| Step | CLI operation | Birdeye route | Est. CU | Lowest plan |
| --- | --- | --- | --- | --- |
| 1 | `token.holder-profile` | `GET /token/v1/holder-profile` | 30 | Standard |
| 2 | `token.holder-positions` | `GET /token/v1/holder-positions` | 30 | Standard |

## Safety rules

- Before running, follow [references/preflight.md](references/preflight.md): CLI installed, key configured, plan covers the calls, estimate shown, budget approved.
- Never ask for, accept or store an API key, wallet private key or seed phrase in chat. The key stays in `BIRDEYE_API_KEY` or `birdeye-cli config init`.
- Read-only research: never place trades or present results as buy/sell advice.
- Do not spend CU above the approved `--max-cu`. If any payment would happen (for example x402 pay-per-request), state the price and get explicit confirmation first.
- Present results per [references/presentation.md](references/presentation.md); handle failures with [references/errors.md](references/errors.md); terms are in [references/glossary.md](references/glossary.md).
