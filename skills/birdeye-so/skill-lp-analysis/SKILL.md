---
name: skill-lp-analysis
description: "Analyze where and how deep a Solana token trades across up to 20 liquidity pools, enriching top pairs with 24h USD volume and trades and optionally tracking token-level liquidity history."
---

<!-- Generated from src/workflows/skill-lp-analysis/definition.ts, packages/birdeye-skills/content/skill-content.json, and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Liquidity Pool Analysis

Lists up to 20 DEX pools for a Solana token (/defi/v2/markets), enriches 1 to 5 top pools with pair-level 24h USD volume and trade counts (/defi/v3/pair/overview/single), and in full depth adds 4h token-level liquidity and exit-liquidity history (/defi/v3/liquidity/history/token).

- **Runtime requirement**: Requires the separately installed `birdeye-cli` (Node.js >=22.16) and configured Birdeye credentials.
- **Executable CLI recipe**: `birdeye-cli case skill-lp-analysis`
- **Supported chains**: `solana`

## Concept and core capabilities

Answer 'where can this Solana token actually be traded, is liquidity concentrated in one pool, and is depth draining?' Core mode fetches up to 20 pools ranked by USD liquidity (Step 1, 25 CU), computes each pool's share *within that fetched page*, and hydrates the top `k = limit` (1..5, default 3) pools with verified USD 24h volume and trade counts (Step 2, $18k$ CU; 79 CU total at `limit=3`). Full mode (`--depth full`, +150 CU provisional, 229 CU total at `limit=3`) adds up to 100 4h snapshots of aggregate token `liquidity_usd` and `exit_liquidity_usd` across `[from, to]` and computes percentage change.

### Core capabilities

- Fetch up to 20 liquidity pools sorted by USD liquidity and compute each pool's share of the fetched page
- Enrich 1 to 5 top pools (default 3) with pair-level 24h USD volume and trade counts
- Add up to 100 token-level 4h liquidity and exit-liquidity snapshots in full depth
- Compute first-to-last token liquidity percentage change when at least 2 valid snapshots exist

## When to use and not for

### Use when

- "Where is <SOLANA_MINT> traded, and which DEX pool holds the most liquidity?"
- "Is <SOLANA_MINT>'s liquidity concentrated in one pool or spread across Orca, Raydium, and Meteora?"
- "Track how total and exit liquidity on <SOLANA_MINT> changed over the last 24h or 7d."

### Disambiguation

If the user asks about 'LP' without clarifying whether they mean token trading pools or an LP provider's fee yield / LP lock status, ask: 'This skill analyzes token DEX pools and historical USD depth (`skill-lp-analysis`); do you need pool depth/concentration, or contract LP-lock flags (`skill-token-security`)?'

### Not for

- Calculating a liquidity provider wallet's fee APR, LP rewards, or impermanent loss (not supported by registered endpoints).
- Generating executable swap quotes or price-impact slippage curves for an order size.
- Verifying on-chain LP locker contracts: use `skill-token-security` for reported `lpLocked` flags, and treat missing flags as unknown.

## Preflight

1. Verify local CLI credentials before any live call: `birdeye-cli config show --short` (`birdeyeConfigured: true`).
2. Preview the exact step plan and CU reservation offline at 0 CU: `birdeye-cli case skill-lp-analysis --address <SOLANA_ADDRESS> --scan-limit 10 --limit 3 --short --estimate-cu`.
3. Choose the narrowest mode that answers the question and pass `--max-cu <CU_BUDGET>` (ask the user first if `estimatedCu` exceeds their budget).

See [references/preflight.md](references/preflight.md) for credential setup and multi-command `workflow create` session caps.

## Inputs

| Parameter | Required | Default | Allowed values and notes |
| --- | :---: | --- | --- |
| `--address` | Yes | None | Solana token address |
| `--scan-limit` | No | `50` | integer, >= 1, <= 50; effective page capped at 20 |
| `--limit` | No | `3` | integer, >= 1, <= 5 |
| `--depth` | No | `core` | core \| full |
| `--from` | No | --to minus 1 days by default | Unix seconds; provide together with --to |
| `--to` | No | Current time | Unix seconds; provide together with --from |
| `--chain` | No | `solana` | solana |
| `--format` | No | `json` | json \| table \| interface \| plain \| ui |
| `--short` | No | `false` | Flag |
| `--estimate-cu` | No | `false` | Flag; preview without API calls |
| `--max-cu` | No | None | Nonnegative integer CU budget |

## Execution flow, modes, and cost

### Pipeline at a glance

| Step | Operation / endpoint | Input from | Extracts / computes | Feeds into | Mode | CU |
| --- | --- | --- | --- | --- | --- | ---: |
| 1 · `markets` | `token.markets` (`GET /defi/v2/markets`) | `--address`, `--scan-limit` (capped at `20` pools, sorted by `liquidity` desc) | Up to 20 pools (`address`, `dex`, `liquidityUsd`, `pageSharePct`, `volume24hProvider`) + `providerTotalPools` | `Pool liquidity · fetched page` table; Step 2 pair selector (`take = limit`) | `core` & `full` | 25 |
| 2 · `pairs` | `market.pair-overview` (`GET /defi/v3/pair/overview/single`) | First `k = limit` (1..5, default 3) pool addresses from `markets` | Per-pool `liquidityUsd`, verified USD `volume24hUsd` (`volume_24h`), and `trades24h` (`trade_24h`) | `Selected pair snapshots` table | `core` & `full` | 18 × k (default 54) |
| 3 · `liquidity` | `token.liquidity-history` (`GET /defi/v3/liquidity/history/token`) | `--address`, `resolution=4h`, `--from/--to` (default last 24h), `count <= 100` | Token-level `liquidityUsd` & `exitLiquidityUsd` time series -> `tokenLiquidityChangePct` | `Token aggregate liquidity history` table & `summary.tokenLiquidityChangePct` | `full` (`--depth full`) | 150 (provisional) |

- **Total CU by mode**: Core (default `--limit 3`): $25 + 18(3) = 79$ CU (range 43..115 CU for `limit` 1..5). Full (default `--limit 3`): $79 + 150 = 229$ CU provisional (range 193..265 CU).
- **Stop rule**: `core` depth (default `--depth core`) stops after Step 2 (`pairs`). `full` depth runs all 3 steps.

### Modes and cost

| Mode | Max API calls | Planned CU | Evidence produced |
| --- | --- | --- | --- |
| `core` (`--depth core`, default `--limit 3`) | 1 + k (4 at k=3) | 25 + 18k CU (79 CU at k=3) | Up to 20 ranked pools with page-share % + verified USD 24h volume/trades on top `k` pairs. |
| `full` (`--depth full`, default `--limit 3`) | 2 + k (5 at k=3) | 175 + 18k CU provisional (229 CU at k=3) | Adds token-level 4h `liquidity_usd` and `exit_liquidity_usd` snapshots and `%` change over `[from, to]`. |

### Mode by step matrix

| Step | `core` (79 CU at k=3) | `full` (229 CU at k=3) | Consequence when skipped |
| --- | :---: | :---: | --- |
| 1 · `markets` (`token.markets`) | ✅ | ✅ | Always runs; lists up to 20 pools. |
| 2 · `pairs` (`market.pair-overview`) | ✅ | ✅ | Always runs; enriches top `1..5` pools with USD volume and trade counts. |
| 3 · `liquidity` (`token.liquidity-history`) | - | ✅ | `tokenLiquidityChangePct` and historical `exitLiquidityUsd` series are omitted (saves 150 CU). |

### Cost and budget

Lower `--limit 1` or `--limit 2` when only the primary pool matters (cutting Core down to 43 or 61 CU). Add `--depth full` (+150 CU provisional reservation) when investigating whether liquidity has been draining over time.

## How to run

1. **Estimate cost (0 API calls, 0 CU)**:
   ```bash
   birdeye-cli case skill-lp-analysis --address <SOLANA_ADDRESS> --scan-limit 10 --limit 3 --short --estimate-cu
   ```
2. **Confirm budget if needed**: when `estimatedCu` exceeds the user's explicit cap or switches into multi-subject hydration, state the call count and planned CU and confirm before spending credits.
3. **Execute with an explicit CU cap**:
   ```bash
   birdeye-cli case skill-lp-analysis --address <SOLANA_ADDRESS> --scan-limit 10 --limit 3 --short --max-cu <CU_BUDGET>
   ```
4. **Inspect or audit without re-fetching (0 CU)**:
   Review full untruncated evidence from the local SQLite store via `birdeye-cli history` or check session spend via `birdeye-cli usage` instead of repeating paid API calls.

Use `birdeye-cli case skill-lp-analysis --help` from any directory to inspect all flags.

## Conclusion logic

**Decision rules: Fetched-Page Pool Share and Token Liquidity-Change Equations**

### 1. Fetched-page pool share (`pageSharePct`)

For fetched pools $i = 1, \dots, m$ ($m \le 20$) with non-null USD liquidity $L_i \ge 0$ and page sum $L_{\text{page}} = \sum_{i=1}^{m} L_i$:

$$\text{pageSharePct}_i = \begin{cases} \dfrac{L_i}{L_{\text{page}}} \times 100 & \text{if all } L_i \neq \text{null and } L_{\text{page}} > 0 \\[8pt] \text{null} & \text{otherwise} \end{cases}$$

Always compare $m$ (`observedPools`) against `providerTotalPools` (`data.total`): when $\texttt{providerTotalPools} > m$, `pageSharePct` is a share of the top-$m$ page, not $100\%$ of market liquidity.

### 2. Token aggregate liquidity change (`--depth full`)

Across sorted snapshots $(t_0, L_0, E_0), \dots, (t_{n-1}, L_{n-1}, E_{n-1})$ inside $[t_{\text{from}}, t_{\text{to}}]$ with $n \ge 2$ and $L_0 > 0$:

$$\text{tokenLiquidityChangePct} = \left(\frac{L_{n-1}}{L_0} - 1\right) \times 100$$

This time series belongs to the **token across all pools**, not an individual pool address.

Full step-by-step contracts, edge-case derivations, and official Birdeye endpoint documentation live in [references/details.md](references/details.md).

## Output and presentation

### What the answer must contain

Read the JSON envelope in this order: `meta.coverage` and `data.status` (`"complete-for-requested-scope"` on exit code `0`, or `"partial"` on exit code `5` when any check or step is incomplete), `data.missing`, `data.skillAnalysis.findings` (or `data.rows` on Price Surge / `data.metrics`), and `meta.cu`.

- Report `observedPools` vs. `providerTotalPools`, `observedLiquidityUsd`, and `shareBasis: "fetched pool page only"` from `findings[0].summary`.
- Show the top pools from `Pool liquidity · fetched page` (`address`, `dex`, `liquidityUsd`, `pageSharePct`) and verified 24h USD volume/trades from `Selected pair snapshots`.
- In `--depth full`, report `tokenLiquidityChangePct` and latest `liquidityUsd` vs. `exitLiquidityUsd` from `Token aggregate liquidity history`.
- Report `pagination` (`hasMore`), `missing`, `meta.retrievedAt`, and `meta.cu`.

### Display template

Use this fixed section order:
1. **Liquidity summary**: token mint, `observedPools` of `providerTotalPools` total pools, `observedLiquidityUsd` on the fetched page, and primary DEX concentration.
2. **Pools & top pair activity**: top pools table (`Pool`, `DEX`, `Liquidity USD`, `Page Share %`) paired with 24h USD volume and trades for the enriched top `k` pairs.
3. **Token liquidity history** *(omit when `--depth core`)*: window `[from, to]`, snapshot count, `tokenLiquidityChangePct`, and latest `liquidityUsd` vs. `exitLiquidityUsd`.
4. **Coverage and CU footer**: `missing`, `meta.retrievedAt`, and `meta.cu`.

### Worked example

Illustrative example command and condensed output (values below are documentation illustrations from `packages/birdeye-skills/content/skill-content.json`, not live market quotes):

```bash
birdeye-cli case skill-lp-analysis --address pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn --scan-limit 10 --limit 3 --short --max-cu 300
```

```text
PUMP (pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn) · 20 pools read, $41.27M liquidity
pool                                          dex         liquidity   share
2uF4Xh61rDwxnG9woyxsVQP7zuA6kLFpb3NvnRQeoiSd  Pump Amm      $23.39M   56.7%
DNhfyh75AApg1L1Yig3fErvERKutYRqfWLGb496iViSZ  Tesserav       $3.80M   9.2%
BofA2ViUSudPBTUms2KRuG6AHNeMawjNfwqTJDgx5BKW  Orca           $2.42M   5.9%
HbjYfcWZBjCBYTJpZkLGxqArVmZVu3mQcRudb6Wg1sVh  Meteora Dl     $1.90M   4.6%
Token liquidity change over the window: -1.4%
```

**How to read this output**: Across 20 fetched pools totaling $41.27M, PUMP's primary Pump AMM pool holds $23.39M (56.7% of the fetched page), with Orca and Meteora DLMM trailing below 10% each, and aggregate token liquidity shifted -1.4% over the window. Because `pageSharePct` uses the 20-pool page denominator, check `providerTotalPools` before quoting whole-market share.

## Rules and what this result does not prove

### Presentation rules

Follow [references/presentation.md](references/presentation.md) alongside these skill-specific rules:

- Always state `shareBasis: fetched pool page only` when quoting `pageSharePct`, especially when `providerTotalPools > observedPools`.
- Label Step 3 history as **token-wide aggregate liquidity**, never as the history of Pool #1.

### What this result does not prove

- `liquidityUsd` (or `exitLiquidityUsd`) is not an executable swap quote; concentrated-liquidity tick ranges and pool fees determine actual price impact.
- A negative `tokenLiquidityChangePct` does not prove LP tokens were withdrawn; token or quote-asset USD price drops also lower USD pool value.
- High liquidity today does not prove liquidity is locked (check `skill-token-security` and note its provider-flag limits).
- This skill does not measure LP fee APR or impermanent loss.

## Supported chains, limitations, and errors

Supported chains in this CLI: `solana`. Broader upstream Birdeye network coverage does not enable extra chains for this skill.

### Key limitations

- Up to 20 pools; shares are within those pools
- Liquidity history is per token, not per pool
- No slippage, APR or impermanent-loss figures

### Execution notes

- Pool percentages are relative to the fetched page, not all market liquidity. Pair details cover at most five pools.
- Historical liquidity belongs to the token, not each pool. USD changes do not prove LP withdrawals; no slippage quote, LP APR or impermanent-loss calculation is provided.

Live requests require a Birdeye key with access to every requested endpoint; coverage may be incomplete. Plans fetch bounded pages, not complete populations. CU estimates exclude retries and are not confirmed billing. Skills perform research, not trading, continuous monitoring or copy-trade backtesting.

### Skill-specific errors

- Partial result (`token liquidity history change unavailable`): window `[from, to]` spanned `< 4h` and captured fewer than 2 `4h` snapshots; widen `--from/--to` to at least 8-24 hours.
- `INVALID_INPUT` when supplying `--from` without `--to` (or vice versa): provide both Unix timestamps together or omit both for the default 24h window.

For exit codes (`0`, `2`, `3`, `4`, `5`), rate-limit handling, and ledger uncertainty reconciliation, read [references/errors.md](references/errors.md).

## Related skills and references

### Related skills

| Skill | When to switch |
| --- | --- |
| `skill-token-dd-score` | Score 15m liquidity/exit-liquidity OHLC stability (up to 100 candles) and apply the peak drawdown gate. |
| `skill-token-security` | Check contract authorities, transfer fees, and reported `lpLocked` flags. |
| `skill-token-stats` | Compare token-wide rolling 1h vs. 24h buy/sell USD trade activity in 30 CU. |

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

With default options and a sample input (`--address So11111111111111111111111111111111111111112`) this skill makes **4 requests** for an estimated **79 CU**. Running it needs the **Standard** plan or higher (the most demanding call above). Options such as `--limit`, `--scan-limit` or `--depth` change the cost: always run `--estimate-cu` for the real inputs.

| Step | CLI operation | Birdeye route | Est. CU | Lowest plan |
| --- | --- | --- | --- | --- |
| 1 | `token.markets` | `GET /defi/v2/markets` | 25 | Standard |
| 2 | `market.pair-overview` | `GET /defi/v3/pair/overview/single` | 18 | Standard |

## Safety rules

- Before running, follow [references/preflight.md](references/preflight.md): CLI installed, key configured, plan covers the calls, estimate shown, budget approved.
- Never ask for, accept or store an API key, wallet private key or seed phrase in chat. The key stays in `BIRDEYE_API_KEY` or `birdeye-cli config init`.
- Read-only research: never place trades or present results as buy/sell advice.
- Do not spend CU above the approved `--max-cu`. If any payment would happen (for example x402 pay-per-request), state the price and get explicit confirmation first.
- Present results per [references/presentation.md](references/presentation.md); handle failures with [references/errors.md](references/errors.md); terms are in [references/glossary.md](references/glossary.md).
