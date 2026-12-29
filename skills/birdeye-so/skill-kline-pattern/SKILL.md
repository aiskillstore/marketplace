---
name: skill-kline-pattern
description: "Read a Solana token's closed OHLCV candlesticks at a chosen resolution and window, classify 1 of 11 price patterns, compute a 0-100 heuristic score and report observed support and resistance."
---

<!-- Generated from src/workflows/skill-kline-pattern/definition.ts, packages/birdeye-skills/content/skill-content.json, and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Token Kline Pattern

Fetches one OHLCV V3 range (/defi/v3/ohlcv), discards open or malformed bars, computes moving-average trend, slope, volatility, window extrema, drawdown, recovery, and volume ratio on >=8 closed candles, and evaluates an 11-rule first-match classifier plus 4 risk penalties to produce a 0-100 heuristic score.

- **Runtime requirement**: Requires the separately installed `birdeye-cli` (Node.js >=22.16) and configured Birdeye credentials.
- **Executable CLI recipe**: `birdeye-cli case skill-kline-pattern`
- **Supported chains**: `solana`

## Concept and core capabilities

Translate raw Solana candlesticks into a reproducible chart classification without subjective visual guessing or open-candle flicker. Before any math runs, the analyzer strips malformed bars ($c \le 0$, $l \le 0$, $h < \max(l, c)$, $c < l$, $v < 0$), deduplicates timestamps, and keeps only **closed** bars satisfying $t + \Delta t \le \min(t_{\text{to}}, t_{\text{now}})$. If fewer than 8 closed candles exist (or the requested span exceeds 5,000 intervals), it returns `score: null` instead of guessing. Otherwise it matches the first qualifying pattern among 11 ordered rules, starts from a neutral base of `50`, adds the pattern delta and up to 4 risk penalties, and clamps to `[0, 100]`.

### Core capabilities

- Filter out incomplete open candles, malformed OHLCV bars and duplicate timestamps before calculation
- Require at least 8 valid closed candles and enforce the 5,000-interval OHLCV V3 window limit
- Evaluate 11 ordered first-match candlestick patterns from trend, slope, volatility, drawdown, recovery and volume ratio
- Compute a 0-100 heuristic score (50 + pattern delta + risk penalties) with every adjustment itemized
- Report window support (min low), resistance (max high), invalid candle count and timestamp gap count

## When to use and not for

### Use when

- "What candlestick pattern is <SOLANA_MINT> forming on the 1H chart over the last 7 days?"
- "Score the 15m chart structure of <SOLANA_MINT> and give observed support and resistance."
- "Is <SOLANA_MINT> in an uptrend channel, basing at lows, or in a slow bleed?"
- "Measure closed-candle drawdown, volatility, and volume ratio on <SOLANA_MINT>."

### Disambiguation

If the user asks for 'chart analysis' without naming a candle resolution or lookback window, ask: 'Should I use the default `15m` candles over 7 days (`--resolution 15m --window-days 7`), or a different timeframe such as `1H` or `4H`?'

### Not for

- Combining candlestick patterns with contract security and top-10 wallet concentration: use `skill-contract-dd`.
- Scoring overall token fundamental/security/holder/liquidity risk 0-100: use `skill-token-dd-score`.
- Inspecting historical USD pool liquidity rather than token price candles: use `skill-lp-analysis` or `skill-rugcheck-audit`.
- Comparing rolling 1h vs. 24h USD buy/sell trade totals without candles: use `skill-token-stats`.

## Preflight

1. Verify local CLI credentials before any live call: `birdeye-cli config show --short` (`birdeyeConfigured: true`).
2. Preview the exact step plan and CU reservation offline at 0 CU: `birdeye-cli case skill-kline-pattern --address <SOLANA_ADDRESS> --short --estimate-cu`.
3. Choose the narrowest mode that answers the question and pass `--max-cu <CU_BUDGET>` (ask the user first if `estimatedCu` exceeds their budget).

See [references/preflight.md](references/preflight.md) for credential setup and multi-command `workflow create` session caps.

## Inputs

| Parameter | Required | Default | Allowed values and notes |
| --- | :---: | --- | --- |
| `--address` | Yes | None | Solana token address |
| `--resolution` | No | `15m` | 1m \| 5m \| 15m \| 30m \| 1H \| 4H \| 1D |
| `--window-days` | No | `7` | integer, >= 1, <= 30 |
| `--from` | No | --to minus 7 days by default | Unix seconds; provide together with --to |
| `--to` | No | Current time | Unix seconds; provide together with --from |
| `--step-overrides` | No | `{}` | JSON object keyed by step ID; parameters validated by each endpoint |
| `--chain` | No | `solana` | solana |
| `--format` | No | `json` | json \| table \| interface \| plain \| ui |
| `--short` | No | `false` | Flag |
| `--estimate-cu` | No | `false` | Flag; preview without API calls |
| `--max-cu` | No | None | Nonnegative integer CU budget |

## Execution flow, modes, and cost

### Pipeline at a glance

| Step | Operation / endpoint | Input from | Extracts / computes | Feeds into | Mode | CU |
| --- | --- | --- | --- | --- | --- | ---: |
| 1 · `candles` | `market.ohlcv` (`GET /defi/v3/ohlcv`) | `--address`, `--resolution` (`1m,5m,15m,30m,1H,4H,1D`), `--window-days` or `--from/--to` | Closed OHLCV bars -> `trend`, `slope`, `volatility`, `drawdown`, `recoveryFromLow`, `volumeRatio`, `observedSupport`, `observedResistance`, `pattern`, `score` | `data.skillAnalysis.findings[0]` (`kind: "kline"`) | Default (single mode) | 100 (provisional max tier) |

- **Total CU by mode**: Reserves 100 CU locally (maximum documented OHLCV V3 dynamic tier; upstream Birdeye tiers charge 25 to 100 CU depending on candle count).
- **Stop rule**: Single-step pipeline: stops after 1 `market.ohlcv` call.

### Modes and cost

| Mode | Max API calls | Planned CU | Evidence produced |
| --- | --- | --- | --- |
| Default (`--resolution 15m --window-days 7`) | 1 | 100 CU (provisional ceiling) | Up to 5,000 intervals of closed OHLCV bars, 11-pattern classification, 0-100 heuristic score, and sample extrema. |

### Mode by step matrix

| Step | Default (all supported resolutions) | Consequence when skipped |
| --- | :---: | --- |
| 1 · `candles` (`market.ohlcv`) | ✅ | Required step. Notice case-sensitive resolutions: minutes are lowercase (`1m`, `5m`, `15m`, `30m`), hours/days uppercase (`1H`, `4H`, `1D`). |

### Cost and budget

The planner reserves 100 CU (the 2,001-5,000 candle tier on `/defi/v3/ohlcv`), while upstream Birdeye dynamic tiers bill 25 CU ($\le 100$ bars), 30 CU ($101\text{--}300$), 40 CU ($301\text{--}1000$), 75 CU ($1001\text{--}2000$), and 100 CU ($2001\text{--}5000$). Windows exceeding 5,000 intervals fail preflight at 0 CU.

## How to run

1. **Estimate cost (0 API calls, 0 CU)**:
   ```bash
   birdeye-cli case skill-kline-pattern --address <SOLANA_ADDRESS> --short --estimate-cu
   ```
2. **Confirm budget if needed**: when `estimatedCu` exceeds the user's explicit cap or switches into multi-subject hydration, state the call count and planned CU and confirm before spending credits.
3. **Execute with an explicit CU cap**:
   ```bash
   birdeye-cli case skill-kline-pattern --address <SOLANA_ADDRESS> --short --max-cu <CU_BUDGET>
   ```
4. **Inspect or audit without re-fetching (0 CU)**:
   Review full untruncated evidence from the local SQLite store via `birdeye-cli history` or check session spend via `birdeye-cli usage` instead of repeating paid API calls.

Use `birdeye-cli case skill-kline-pattern --help` from any directory to inspect all flags.

## Conclusion logic

**Scoring model: Closed-Candle Pattern Classification and Heuristic Scoring (`reference-kline-closed-v1`)**

### 1. Closed-candle feature equations ($n \ge 8$ valid closed bars sorted by $t_0 < \dots < t_{n-1}$)

Let interval width be $\Delta t \in \{60, 300, 900, 1800, 3600, 14400, 86400\}$ seconds. A bar $(t_i, h_i, l_i, c_i, v_i)$ is kept iff $t_i \ge t_{\text{from}}$ and $t_i + \Delta t \le \min(t_{\text{to}}, t_{\text{now}})$.

$$r_{\text{ma}} = \frac{\operatorname{mean}(c_{-9..})}{\operatorname{mean}(c_{-21..})}, \qquad \text{trend} = \begin{cases} \texttt{flat} & n < 9 \text{ or } 0.997 \le r_{\text{ma}} \le 1.003 \\ \texttt{up} & r_{\text{ma}} > 1.003 \\ \texttt{down} & r_{\text{ma}} < 0.997 \end{cases}$$

$$\text{slope} = \begin{cases} \dfrac{\operatorname{mean}(c_{-5..})}{\operatorname{mean}(c_{-24..-19})} - 1 & n \ge 24 \\[8pt] \dfrac{c_{n-1}}{c_0} - 1 & 8 \le n < 24 \end{cases}, \qquad \text{volatility} = \operatorname{mean}_{i \in [-14..n)}\!\left(\frac{h_i - l_i}{c_i}\right)$$

$$R_{\text{res}} = \max_i h_i, \quad S_{\text{sup}} = \min_i l_i, \quad D = \frac{R_{\text{res}} - c_{n-1}}{R_{\text{res}}}, \quad U = \frac{c_{n-1} - S_{\text{sup}}}{S_{\text{sup}}}, \quad V_r = \begin{cases} \dfrac{v_{n-1}}{\operatorname{mean}(v_{-21..-1})} & n \ge 22 \land \bar{v} > 0 \\ \text{null} & \text{otherwise} \end{cases}$$

### 2. First-match pattern delta $\Delta_{\text{pat}}$ and penalty score

The classifier picks the **first** matching rule (defaulting to `sideways_consolidation`, $\Delta_{\text{pat}} = 0$), adds any triggered risk penalties ($D > 0.50 \Rightarrow -10$; $U > 1.00 \Rightarrow -5$; $\text{volatility} > 0.20 \Rightarrow -5$; $V_r \neq \text{null} \land V_r < 0.50 \Rightarrow -5$), and clamps to $[0, 100]$:

$$\text{Score} = \operatorname{clamp}\!\left(50 + \Delta_{\text{pat}} + \sum_{k} \Delta_{\text{pen},k},\; 0,\; 100\right)$$

See [references/details.md](references/details.md) for the complete 11-row ordered decision table.

Full step-by-step contracts, edge-case derivations, and official Birdeye endpoint documentation live in [references/details.md](references/details.md).

## Output and presentation

### What the answer must contain

Read the JSON envelope in this order: `meta.coverage` and `data.status` (`"complete-for-requested-scope"` on exit code `0`, or `"partial"` on exit code `5` when any check or step is incomplete), `data.missing`, `data.skillAnalysis.findings` (or `data.rows` on Price Surge / `data.metrics`), and `meta.cu`.

- Report `pattern`, `score` (`0-100`), `trend`, and itemized `adjustments[]` from `data.skillAnalysis.findings[0]`.
- Report supporting measurements: `slope`, `volatility`, `drawdown`, `recoveryFromLow`, and `volumeRatio` (noting `null` when `< 22` closed candles).
- Report `observedSupport` ($\min l_i$) and `observedResistance` ($\max h_i$), explicitly labeling them as window extrema.
- Report data-hygiene counts: `closedCandles`, `invalidCandles`, `gapCount`, `meta.retrievedAt`, and `meta.cu`.

### Display template

Use this fixed section order:
1. **Pattern & score headline**: token address, resolution, window, `closedCandles` count (`gapCount`, `invalidCandles`), `pattern`, `score / 100`, and `trend`.
2. **Score breakdown**: base `50` + each `{ reason, delta }` in `adjustments[]`. *(If `score === null`, display the exact `missing` reason instead.)*
3. **Key chart measurements**: `slope`, `volatility`, `drawdown`, `recoveryFromLow`, `volumeRatio`, `observedSupport`, and `observedResistance`.
4. **Coverage and CU footer**: `meta.coverage`, `meta.retrievedAt`, and `meta.cu` (100 CU provisional reservation).

### Worked example

Illustrative example command and condensed output (values below are documentation illustrations from `packages/birdeye-skills/content/skill-content.json`, not live market quotes):

```bash
birdeye-cli case skill-kline-pattern --address pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn --short --max-cu 300
```

```text
PUMP (pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn) · 1H candles, 167 closed
Pattern: sideways_consolidation · score 50 / 100 · trend flat
Drawdown 25.8% · recovery from low 14.3% · volume ratio 0.54
Observed support $0.00375 · resistance $0.00578
```

**How to read this output**: Across 167 closed 1H candles, PUMP fell into `sideways_consolidation` (`score 50 / 100`): drawdown was 25.8%, recovery 14.3%, and volume ratio 0.54 (just above the 0.50 low-volume penalty cutoff), leaving zero positive or negative adjustments. Support ($0.00375) and resistance ($0.00578) are the 7-day sample min/max, not order-book liquidity walls.

## Rules and what this result does not prove

### Presentation rules

Follow [references/presentation.md](references/presentation.md) alongside these skill-specific rules:

- Pass case-sensitive `--resolution` values exactly: `1m`, `5m`, `15m`, `30m`, `1H`, `4H`, `1D` (`1h` lowercase is rejected).
- Check `(to - from) / interval_seconds <= 5000` before choosing `--resolution 1m` over multi-day windows (`1m` maxes out at ~3.47 days; default 7 days at `1m` exceeds 5,000 intervals and fails preflight).

### What this result does not prove

- A high pattern score (such as `uptrend_channel` at `75 / 100`) is a backward-looking price heuristic, not a statistically validated backtest or return forecast.
- `observedSupport` and `observedResistance` are simple window minimum low and maximum high, not order-book depth or AMM liquidity concentration.
- Bullish candlestick structure does not prove contract safety, unlocked-LP absence, or non-wash-traded volume.
- `gapCount > 0` often reflects periods with zero on-chain trades rather than missing API outages.

## Supported chains, limitations, and errors

Supported chains in this CLI: `solana`. Broader upstream Birdeye network coverage does not enable extra chains for this skill.

### Key limitations

- Candles from 1m to 1D; needs at least 8 closed candles
- Support and resistance are observed levels, not forecasts
- The score is a heuristic, not a backtest

### Execution notes

- Supports 1m, 5m, 15m, 30m, 1H, 4H and 1D candles over a maximum 5000-interval request window. Intervals are case-sensitive; closed valid candles only, with at least eight required.
- Reports invalid candles and gaps; a missing volume baseline receives no volume adjustment. Observed support/resistance are sample extrema, not forecasts.
- The pattern score is a heuristic, not a backtest or prediction. OHLCV CU reserves the largest documented tier; actual billing may differ.

Live requests require a Birdeye key with access to every requested endpoint; coverage may be incomplete. Plans fetch bounded pages, not complete populations. CU estimates exclude retries and are not confirmed billing. Skills perform research, not trading, continuous monitoring or copy-trade backtesting.

### Skill-specific errors

- `INVALID_INPUT` (`Candle window exceeds 5000 intervals`): shorten `--window-days` (e.g. `--window-days 3` for `1m`) or choose a coarser `--resolution` (`5m`, `15m`, `1H`).
- Partial result (`Need at least 8 valid closed candles`): newly launched or illiquid tokens may have fewer than 8 traded intervals; widen `--window-days` or lower `--resolution`.

For exit codes (`0`, `2`, `3`, `4`, `5`), rate-limit handling, and ledger uncertainty reconciliation, read [references/errors.md](references/errors.md).

## Related skills and references

### Related skills

| Skill | When to switch |
| --- | --- |
| `skill-contract-dd` | Pair this candlestick classification with contract controls and top-10 wallet concentration. |
| `skill-token-stats` | Inspect USD buy/sell volume and active wallet counts across rolling 1h/24h windows (30 CU). |
| `skill-token-dd-score` | Evaluate full 5-pillar token risk including security, holders, liquidity OHLC, and smart money. |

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

With default options and a sample input (`--address So11111111111111111111111111111111111111112`) this skill makes **1 request** for an estimated **100 CU**. Running it needs the **Standard** plan or higher (the most demanding call above). Options such as `--limit`, `--scan-limit` or `--depth` change the cost: always run `--estimate-cu` for the real inputs.

| Step | CLI operation | Birdeye route | Est. CU | Lowest plan |
| --- | --- | --- | --- | --- |
| 1 | `market.ohlcv` | `GET /defi/v3/ohlcv` | 100 | Standard |

## Safety rules

- Before running, follow [references/preflight.md](references/preflight.md): CLI installed, key configured, plan covers the calls, estimate shown, budget approved.
- Never ask for, accept or store an API key, wallet private key or seed phrase in chat. The key stays in `BIRDEYE_API_KEY` or `birdeye-cli config init`.
- Read-only research: never place trades or present results as buy/sell advice.
- Do not spend CU above the approved `--max-cu`. If any payment would happen (for example x402 pay-per-request), state the price and get explicit confirmation first.
- Present results per [references/presentation.md](references/presentation.md); handle failures with [references/errors.md](references/errors.md); terms are in [references/glossary.md](references/glossary.md).
