<!-- Generated from src/workflows/skill-kline-pattern/definition.ts and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Token Kline Pattern: API, Mathematical, and Field Reference

Companion reference for [../SKILL.md](../SKILL.md) (`skill-kline-pattern`).

## Official Birdeye API endpoints and CU pricing

All endpoint paths, parameters, and Compute Unit (CU) models below are verified against official Birdeye Data Services documentation:
- [What is Compute Unit Cost](https://data.birdeye.so/docs/guides/what-is-compute-unit-cost)
- [Dynamic Compute Unit Cost](https://data.birdeye.so/docs/guides/compute-unit-cost/dynamic-compute-unit-cost)
- [Error Handling](https://data.birdeye.so/docs/guides/error-handling)

| CLI operation | HTTP endpoint | Official Birdeye documentation | CLI reservation | Upstream Birdeye CU rule |
| --- | --- | --- | --- | --- |
| `market.ohlcv` | `GET /defi/v3/ohlcv` | [OHLCV V3](https://data.birdeye.so/docs/data-api/price-ohlcv/get-defi-v3-ohlcv) | 100 CU provisional upper bound | Dynamic by candle count: <=100: 25 CU; <=300: 30 CU; <=1000: 40 CU; <=2000: 75 CU; <=5000: 100 CU |

## Step-by-step specification

### 1 · `candles`

- **CLI operation & wire endpoint**: `market.ohlcv` (`GET /defi/v3/ohlcv`)
- **Official Birdeye reference**: [OHLCV V3](https://data.birdeye.so/docs/data-api/price-ohlcv/get-defi-v3-ohlcv)
- **Active mode & max calls**: Default; max calls per run: 1
- **CU reservation**: 100 CU provisional upper bound *(upstream: Dynamic by candle count: <=100: 25 CU; <=300: 30 CU; <=1000: 40 CU; <=2000: 75 CU; <=5000: 100 CU)*
- **Request parameters**: `address`, `type: resolution` (`1m`, `5m`, `15m`, `30m`, `1H`, `4H`, `1D`, case-sensitive), `time_from: from`, `time_to: to`, plus Runner query defaults `mode=range&currency=usd`.
- **Extracted fields & units**: USD OHLCV bars (`unix_time`/`t`, `h`, `l`, `c`, `v`). Under `--short`, stdout compacts `data.sources[0].data` into `{ columns, rows }` while keeping full `skillAnalysis.findings[0]` metrics.
- **Missing or failure behavior**: If `< 8` valid closed candles remain, returns `score: null, pattern: null` with `missing: ["Need at least 8 valid closed candles; got N."]` and `status: "partial"` (exit `5`).

## Complete derivations and rules

**Scoring model: Closed-Candle Pattern Classification and Heuristic Scoring (`reference-kline-closed-v1`)**

### 1. Closed-candle feature equations ($n \ge 8$ valid closed bars sorted by $t_0 < \dots < t_{n-1}$)

Let interval width be $\Delta t \in \{60, 300, 900, 1800, 3600, 14400, 86400\}$ seconds. A bar $(t_i, h_i, l_i, c_i, v_i)$ is kept iff $t_i \ge t_{\text{from}}$ and $t_i + \Delta t \le \min(t_{\text{to}}, t_{\text{now}})$.

$$r_{\text{ma}} = \frac{\operatorname{mean}(c_{-9..})}{\operatorname{mean}(c_{-21..})}, \qquad \text{trend} = \begin{cases} \texttt{flat} & n < 9 \text{ or } 0.997 \le r_{\text{ma}} \le 1.003 \\ \texttt{up} & r_{\text{ma}} > 1.003 \\ \texttt{down} & r_{\text{ma}} < 0.997 \end{cases}$$

$$\text{slope} = \begin{cases} \dfrac{\operatorname{mean}(c_{-5..})}{\operatorname{mean}(c_{-24..-19})} - 1 & n \ge 24 \\[8pt] \dfrac{c_{n-1}}{c_0} - 1 & 8 \le n < 24 \end{cases}, \qquad \text{volatility} = \operatorname{mean}_{i \in [-14..n)}\!\left(\frac{h_i - l_i}{c_i}\right)$$

$$R_{\text{res}} = \max_i h_i, \quad S_{\text{sup}} = \min_i l_i, \quad D = \frac{R_{\text{res}} - c_{n-1}}{R_{\text{res}}}, \quad U = \frac{c_{n-1} - S_{\text{sup}}}{S_{\text{sup}}}, \quad V_r = \begin{cases} \dfrac{v_{n-1}}{\operatorname{mean}(v_{-21..-1})} & n \ge 22 \land \bar{v} > 0 \\ \text{null} & \text{otherwise} \end{cases}$$

### 2. First-match pattern delta $\Delta_{\text{pat}}$ and penalty score

The classifier picks the **first** matching rule (defaulting to `sideways_consolidation`, $\Delta_{\text{pat}} = 0$), adds any triggered risk penalties ($D > 0.50 \Rightarrow -10$; $U > 1.00 \Rightarrow -5$; $\text{volatility} > 0.20 \Rightarrow -5$; $V_r \neq \text{null} \land V_r < 0.50 \Rightarrow -5$), and clamps to $[0, 100]$:

$$\text{Score} = \operatorname{clamp}\!\left(50 + \Delta_{\text{pat}} + \sum_{k} \Delta_{\text{pen},k},\; 0,\; 100\right)$$

See [the extended notes below](#extended-notes-and-edge-cases) for the complete 11-row ordered decision table.

## Extended notes and edge cases

### Ordered 11-pattern first-match rule table

Rules are evaluated strictly from order $1$ to $10$; if none match, rule $11$ applies (where $\tilde{V}_r = V_r \ ?? \ 0$):

| Order | Pattern ID | First-match condition | Pattern delta $\Delta_{\text{pat}}$ |
| ---: | --- | --- | --- |
| 1 | `vertical_run_up` | $\text{slope} > 0.30 \land \text{trend} = \texttt{up}$ | $+25 - (10 \text{ if } D > 0.20 \text{ else } 0)$ |
| 2 | `uptrend_channel` | $\text{trend} = \texttt{up} \land 0.005 \le \text{slope} \le 0.30 \land D < 0.25$ | $+20 + (5 \text{ if } \tilde{V}_r > 1.20 \text{ else } 0)$ |
| 3 | `breakdown` | $\text{trend} = \texttt{down} \land \text{slope} < -0.10 \land D > 0.20$ | $-25$ |
| 4 | `bounce_off_lows` | $D > 0.25 \land U > 0.15 \land \text{trend} \neq \texttt{down}$ | $+15 + (5 \text{ if } \tilde{V}_r > 1.30 \text{ else } 0)$ |
| 5 | `distribution_at_highs` | $U > 0.50 \land D < 0.15 \land \text{trend} \neq \texttt{up} \land \tilde{V}_r > 1.50$ | $-20$ |
| 6 | `slow_bleed` | $\text{trend} = \texttt{down} \land -0.30 \le \text{slope} < -0.005$ | $-15$ |
| 7 | `basing_at_lows` | $D > 0.40 \land U < 0.10 \land \text{trend} = \texttt{flat}$ | $+10$ |
| 8 | `wide_chop` | $\text{volatility} > 0.12 \land \text{trend} = \texttt{flat}$ | $-5$ |
| 9 | `bullish_consolidation` | $\text{trend} = \texttt{up} \land 0 \le \text{slope} \le 0.01 \land \text{volatility} < 0.05$ | $+12$ |
| 10 | `bearish_consolidation` | $\text{trend} = \texttt{down} \land -0.01 \le \text{slope} \le 0 \land \text{volatility} < 0.05$ | $-12$ |
| 11 | `sideways_consolidation` | Fallback when rules 1-10 do not match | $0$ |

### Post-pattern penalty adjustments (cumulative)

| Condition | Adjustment reason | $\Delta_{\text{pen}}$ |
| --- | --- | ---: |
| $D > 0.50$ | `drawdown > 50%` | $-10$ |
| $U > 1.00$ | `recovery from low > 100%` | $-5$ |
| $\text{volatility} > 0.20$ | `volatility > 20%` | $-5$ |
| $V_r \neq \text{null} \land V_r < 0.50$ | `volume ratio < 0.5` | $-5$ |

Note that when $n < 22$ or baseline volume is zero, $V_r = \text{null}$ and the `volume ratio < 0.5` penalty is skipped rather than falsely applied.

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
| `data.skillAnalysis.findings[0].pattern` / `.score` | `string \| null` / `number \| null` | Matched pattern name and clamped `0-100` heuristic score (`null` when `< 8` valid closed candles). |
| `data.skillAnalysis.findings[0].adjustments` | `array` | Ordered list of `{ reason, delta }` entries applied to the neutral `50` baseline. |
| `data.skillAnalysis.findings[0].observedSupport` / `.observedResistance` | `number` | Minimum `l` and maximum `h` in USD across valid closed candles in the window. |
| `data.skillAnalysis.findings[0].closedCandles` / `.invalidCandles` / `.gapCount` | `integer` | Valid closed bar count, discarded malformed bar count, and non-contiguous timestamp step count. |

## Companion files in this package

- [../SKILL.md](../SKILL.md): quick operational guide, mode matrix, and display template.
- [preflight.md](preflight.md): credential check, `--estimate-cu`, and `--max-cu` session budgeting.
- [presentation.md](presentation.md): unit, `null`-preservation, and window-isolation rules.
- [errors.md](errors.md): CLI exit codes, application error codes, and upstream HTTP statuses.
- [glossary.md](glossary.md): Birdeye Data terms, plan tiers, and metric definitions.
