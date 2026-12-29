---
name: skill-token-stats
description: "Get a Solana token's valuation and activity stats (price, market cap, FDV, liquidity, holder count, trades, buy/sell USD volume and active wallets) across rolling windows from 1m to 24h."
---

<!-- Generated from src/workflows/skill-token-stats/definition.ts, packages/birdeye-skills/content/skill-content.json, and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Token Stats

Pairs Birdeye Token Overview (/defi/token_overview) with single-token Trade Data (/defi/v3/token/trade-data/single) to deliver a unified valuation snapshot and 1 to 8 rolling activity windows at 30 CU.

- **Runtime requirement**: Requires the separately installed `birdeye-cli` (Node.js >=22.16) and configured Birdeye credentials.
- **Executable CLI recipe**: `birdeye-cli case skill-token-stats`
- **Supported chains**: `solana`

## Concept and core capabilities

Give an instant, unit-normalized market card for a Solana token without paying for holder pages, candles, or scoring. Step 1 (`overview`, 18 CU) captures point-in-time price, market cap, FDV, USD liquidity, and total holder count. Step 2 (`activity`, 12 CU) fetches exact rolling buy/sell USD volumes, trade counts, price-change percentages, and active wallet counts across `--stats-frames` (default `1h,24h`, configurable across `1m,5m,15m,30m,1h,2h,4h,8h,24h`). Rolling windows are anchored to retrieval time and overlap (`1h` sits inside `24h`), so `--from/--to` is rejected at preflight and windows are never added together.

### Core capabilities

- Combine point-in-time valuation (price, market cap, FDV, liquidity, holders) with multi-window trade data in 30 CU
- Compare 1 to 8 rolling windows (1m, 5m, 15m, 30m, 1h, 2h, 4h, 8h, 24h; default 1h and 24h)
- Report USD buy volume, sell volume, trade count and unique active wallets per window
- Keep overlapping rolling windows separate and reject arbitrary historical --from/--to timestamps

## When to use and not for

### Use when

- "Give me a full market snapshot of <SOLANA_MINT>: price, market cap, FDV, liquidity, and holders."
- "Compare the last 1h of buy/sell volume and active wallets on <SOLANA_MINT> against the last 24h."
- "How many trades and unique wallets hit <SOLANA_MINT> across 5m, 1h, 4h, and 24h?"

### Disambiguation

If the user asks for token volume or activity over a specific past date range (for example 'yesterday from 12:00 to 18:00 UTC'), ask: 'Token Stats only reads live rolling windows ending now; would you like rolling stats (`skill-token-stats`) or historical OHLCV candles for that dated window (`skill-kline-pattern`)?'

### Not for

- Historical candlestick charts, support/resistance, or arbitrary dated `--from/--to` price/volume series: use `skill-kline-pattern`.
- Evaluating contract security flags or composite 0-100 due-diligence risk: use `skill-token-security` or `skill-token-dd-score`.
- Breaking liquidity down across individual DEX pools: use `skill-lp-analysis`.
- Seeing which specific wallets drove the volume: use `skill-top-trader-analysis` or `skill-kol-signal`.

## Preflight

1. Verify local CLI credentials before any live call: `birdeye-cli config show --short` (`birdeyeConfigured: true`).
2. Preview the exact step plan and CU reservation offline at 0 CU: `birdeye-cli case skill-token-stats --address <SOLANA_ADDRESS> --stats-frames 1h,24h --short --estimate-cu`.
3. Choose the narrowest mode that answers the question and pass `--max-cu <CU_BUDGET>` (ask the user first if `estimatedCu` exceeds their budget).

See [references/preflight.md](references/preflight.md) for credential setup and multi-command `workflow create` session caps.

## Inputs

| Parameter | Required | Default | Allowed values and notes |
| --- | :---: | --- | --- |
| `--address` | Yes | None | Solana token address |
| `--stats-frames` | No | `["1h","24h"]` | Comma-separated 1m \| 5m \| 30m \| 1h \| 2h \| 4h \| 8h \| 24h (1–8 items) |
| `--chain` | No | `solana` | solana |
| `--format` | No | `json` | json \| table \| interface \| plain \| ui |
| `--short` | No | `false` | Flag |
| `--estimate-cu` | No | `false` | Flag; preview without API calls |
| `--max-cu` | No | None | Nonnegative integer CU budget |

## Execution flow, modes, and cost

### Pipeline at a glance

| Step | Operation / endpoint | Input from | Extracts / computes | Feeds into | Mode | CU |
| --- | --- | --- | --- | --- | --- | ---: |
| 1 · `overview` | `token.overview` (`GET /defi/token_overview`) | `--address` | `symbol`, `priceUsd`, `marketCapUsd`, `fdvUsd`, `liquidityUsd`, `holders` | `summary` & `Token snapshot` table | Default (fixed 2-step pipeline) | 18 |
| 2 · `activity` | `token.trade-data` (`GET /defi/v3/token/trade-data/single`) | `--address`, `--stats-frames` (1..8 unique frames, default `1h,24h`) | Per-frame `priceChangePct`, `volumeUsd`, `buyUsd`, `sellUsd`, `trades` (`trade_<f>`), `activeWallets` (`unique_wallet_<f>`) | `Rolling activity windows` table | Default (fixed 2-step pipeline) | 12 |

- **Total CU by mode**: 30 CU fixed before retries (18 CU `token.overview` + 12 CU `token.trade-data`), regardless of whether 1 or 8 `--stats-frames` are requested.
- **Stop rule**: Runs both steps sequentially (2 calls, 30 CU total); rejects `--step-overrides` and `--from/--to`.

### Modes and cost

| Mode | Max API calls | Planned CU | Evidence produced |
| --- | --- | --- | --- |
| Default (`--stats-frames 1h,24h` or 1..8 custom frames) | 2 | 30 CU | Valuation/holder snapshot + side-by-side rolling buy/sell/trade/wallet activity tables. |

### Mode by step matrix

| Step | Default (2 calls, 30 CU) | Consequence when skipped |
| --- | :---: | --- |
| 1 · `overview` (`token.overview`) | ✅ | Supplies point-in-time valuation, liquidity, and holder count (18 CU). |
| 2 · `activity` (`token.trade-data`) | ✅ | Supplies requested rolling activity frames `1m..24h` in one 12 CU call. |

### Cost and budget

Requesting additional frames in `--stats-frames` (up to all 8: `1m,5m,15m,30m,1h,2h,4h,24h`) costs the same 12 CU on `token.trade-data` (30 CU total).

## How to run

1. **Estimate cost (0 API calls, 0 CU)**:
   ```bash
   birdeye-cli case skill-token-stats --address <SOLANA_ADDRESS> --stats-frames 1h,24h --short --estimate-cu
   ```
2. **Confirm budget if needed**: when `estimatedCu` exceeds the user's explicit cap or switches into multi-subject hydration, state the call count and planned CU and confirm before spending credits.
3. **Execute with an explicit CU cap**:
   ```bash
   birdeye-cli case skill-token-stats --address <SOLANA_ADDRESS> --stats-frames 1h,24h --short --max-cu <CU_BUDGET>
   ```
4. **Inspect or audit without re-fetching (0 CU)**:
   Review full untruncated evidence from the local SQLite store via `birdeye-cli history` or check session spend via `birdeye-cli usage` instead of repeating paid API calls.

Use `birdeye-cli case skill-token-stats --help` from any directory to inspect all flags.

## Conclusion logic

**Decision rules: Rolling-Window Alignment and Non-Additivity**

The report aligns two distinct Birdeye endpoints without conflating field names or adding nested windows:

- **Wire field mapping** on `/defi/v3/token/trade-data/single` for frame $f \in \{\texttt{1m}, \texttt{5m}, \texttt{15m}, \texttt{30m}, \texttt{1h}, \texttt{2h}, \texttt{4h}, \texttt{8h}, \texttt{24h}\}$:
  - Price change: $\texttt{price\_change\_}f\texttt{\_percent}$ (percentage points)
  - Volumes (USD): $V_f = \texttt{volume\_}f\texttt{\_usd}$, $V_{\text{buy},f} = \texttt{volume\_buy\_}f\texttt{\_usd}$, $V_{\text{sell},f} = \texttt{volume\_sell\_}f\texttt{\_usd}$
  - Counts: $T_f = \texttt{trade\_}f$ *(note: `trade_<f>_count` belongs to Token List V3, not Trade Data)*, $W_f = \texttt{unique\_wallet\_}f$
- **Nested window invariant**: for $f_1 < f_2$ (e.g. $\text{1h} \subset \text{24h}$), the 1h interval is a subset of the 24h interval; never compute $V_{1\text{h}} + V_{24\text{h}}$. To compare pace, compare hourly run-rate $V_{1\text{h}}$ against $V_{24\text{h}} / 24$.
- **Valuation separation**: when `marketCapUsd` is `null` (circulating supply unknown upstream), keep it `null` rather than substituting `fdvUsd`.

Full step-by-step contracts, edge-case derivations, and official Birdeye endpoint documentation live in [references/details.md](references/details.md).

## Output and presentation

### What the answer must contain

Read the JSON envelope in this order: `meta.coverage` and `data.status` (`"complete-for-requested-scope"` on exit code `0`, or `"partial"` on exit code `5` when any check or step is incomplete), `data.missing`, `data.skillAnalysis.findings` (or `data.rows` on Price Surge / `data.metrics`), and `meta.cu`.

- Report `symbol`, `address`, `priceUsd`, `marketCapUsd`, `fdvUsd`, `liquidityUsd`, and `holders` from `data.skillAnalysis.findings[0].summary` / `tables[0]`.
- Present the `Rolling activity windows` table (`tables[1]`) showing `frame`, `priceChangePct`, `volumeUsd`, `buyUsd`, `sellUsd`, `trades`, and `activeWallets` separately per window.
- Flag any `missing` fields (for example `marketCapUsd unavailable`) rather than substituting `fdvUsd` or `0`.
- Report distinct retrieval timestamps if Steps 1 and 2 differ, `meta.coverage`, and `meta.cu` (30 CU).

### Display template

Use this fixed section order:
1. **Token snapshot**: symbol, mint address, price (USD), market cap (USD), FDV (USD), liquidity (USD), and holder count.
2. **Rolling activity windows table**: one row per requested frame (`Window`, `Price %`, `Volume USD`, `Buy USD`, `Sell USD`, `Trades`, `Active Wallets`), noting windows overlap.
3. **Coverage and CU footer**: `missing` fields (omit list if empty), `meta.retrievedAt`, and `meta.cu` (30 CU).

### Worked example

Illustrative example command and condensed output (values below are documentation illustrations from `packages/birdeye-skills/content/skill-content.json`, not live market quotes):

```bash
birdeye-cli case skill-token-stats --address pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn --stats-frames 1h,24h --short --max-cu 300
```

```text
PUMP (pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn) · price $0.00434
Market cap $1.78B · FDV $3.58B · liquidity $45.12M · 426,562 holders
window  price    volume     buys      sells     trades    wallets
1h       +1.6%  $870.81K  $517.38K  $353.43K     7,731      823
24h      -2.0%   $45.17M   $23.19M   $21.98M   441,940   29,784
```

**How to read this output**: PUMP trades at $0.00434 ($1.78B market cap, $3.58B FDV, $45.12M liquidity, 426,562 holders), with $870.81K 1h volume (+1.6% price) inside $45.17M 24h volume (-2.0% price). Because 1h is nested inside 24h, the 1h pace ($870.81K/h) is slower than the 24h hourly average ($1.88M/h).

## Rules and what this result does not prove

### Presentation rules

Follow [references/presentation.md](references/presentation.md) alongside these skill-specific rules:

- Never add `volumeUsd`, `trades`, or `activeWallets` across multiple rows of `Rolling activity windows`.
- Reject `--from` and `--to` queries on this skill rather than pretending rolling frames cover a historical date.

### What this result does not prove

- Higher buy USD than sell USD (`buyUsd > sellUsd`) measures directional swap volume, not net capital locked or guaranteed price appreciation.
- High `holders` count can include dust wallets or airdrop recipients and does not prove organic community distribution.
- Point-in-time `liquidityUsd` is aggregate USD value across pools, not an executable zero-slippage swap quote.
- Market cap and trade volume provide no contract security guarantee.

## Supported chains, limitations, and errors

Supported chains in this CLI: `solana`. Broader upstream Birdeye network coverage does not enable extra chains for this skill.

### Key limitations

- Current data only, no historical snapshots
- Time windows overlap; don't add them together

### Execution notes

- Two current-data requests, not historical snapshot reconstruction. Windows overlap and must not be added together.
- Volume is reported in USD, token counts are separate, and market cap is not substituted with FDV when unavailable.

Live requests require a Birdeye key with access to every requested endpoint; coverage may be incomplete. Plans fetch bounded pages, not complete populations. CU estimates exclude retries and are not confirmed billing. Skills perform research, not trading, continuous monitoring or copy-trade backtesting.

### Skill-specific errors

- `INVALID_INPUT` (`Token Stats uses rolling statsFrames, not historical from/to`): remove `--from` and `--to`, or switch to `skill-kline-pattern` for historical candles.
- `INVALID_INPUT` (`Stats frames must be unique`): remove duplicate frame names in `--stats-frames`.

For exit codes (`0`, `2`, `3`, `4`, `5`), rate-limit handling, and ledger uncertainty reconciliation, read [references/errors.md](references/errors.md).

## Related skills and references

### Related skills

| Skill | When to switch |
| --- | --- |
| `skill-kline-pattern` | Need historical OHLCV candles, chart pattern classification, or a dated `--from/--to` window. |
| `skill-token-security` | Add a 30-CU contract risk check alongside market stats. |
| `skill-top-trader-analysis` | See which top 10 wallets generated the observed trading volume. |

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

With default options and a sample input (`--address So11111111111111111111111111111111111111112`) this skill makes **2 requests** for an estimated **30 CU**. Running it needs the **Standard** plan or higher (the most demanding call above). Options such as `--limit`, `--scan-limit` or `--depth` change the cost: always run `--estimate-cu` for the real inputs.

| Step | CLI operation | Birdeye route | Est. CU | Lowest plan |
| --- | --- | --- | --- | --- |
| 1 | `token.overview` | `GET /defi/token_overview` | 18 | Standard |
| 2 | `token.trade-data` | `GET /defi/v3/token/trade-data/single` | 12 | Standard |

## Safety rules

- Before running, follow [references/preflight.md](references/preflight.md): CLI installed, key configured, plan covers the calls, estimate shown, budget approved.
- Never ask for, accept or store an API key, wallet private key or seed phrase in chat. The key stays in `BIRDEYE_API_KEY` or `birdeye-cli config init`.
- Read-only research: never place trades or present results as buy/sell advice.
- Do not spend CU above the approved `--max-cu`. If any payment would happen (for example x402 pay-per-request), state the price and get explicit confirmation first.
- Present results per [references/presentation.md](references/presentation.md); handle failures with [references/errors.md](references/errors.md); terms are in [references/glossary.md](references/glossary.md).
