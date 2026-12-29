---
name: skill-token-dd-score
description: "Score any Solana token 0-100 with an A+ to F rating across five pillars (security, holder concentration, trading activity, liquidity and smart money), reporting each pillar's score, coverage, drawdown gate and deductions."
---

<!-- Generated from src/workflows/skill-token-dd-score/definition.ts, packages/birdeye-skills/content/skill-content.json, and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Token Due-Diligence Score

Collects 2 (`standard`) or 7 (`advanced`) Birdeye datasets for a Solana mint, evaluates 28 deterministic sub-signals across five pillars with missing-signal weight renormalization, applies a peak-to-current liquidity drawdown gate and honeypot hard stop, and persists full payloads to SQLite for 0-CU local re-scoring.

- **Runtime requirement**: Requires the separately installed `birdeye-cli` (Node.js >=22.16) and configured Birdeye credentials.
- **Executable CLI recipe**: `birdeye-cli case skill-token-dd-score` (or `token-dd-score`)
- **Supported chains**: `solana`

## Concept and core capabilities

Turn 'how risky is this Solana token?' into an auditable 0-100 score (`A+` to `F`) where every deduction traces to an exact API input and mathematical ramp. Standard mode fetches `token.overview` (with `money_flow`) and `token.security` (2 calls, 51 CU) for a fast four-pillar check without smart-money or OHLC candles. Advanced mode (default, 7 calls, provisional 181 CU) adds wallet-level holder distribution, labeled cohorts, top-100 holders, tagged money flow (`smart_money`, `whales`, `kol`), and liquidity/exit-liquidity OHLC candles. Three rules govern every calculation: (1) missing signals become `N/A` and drop out of the denominator so missing data lowers `coverage` rather than faking `0` or `100`; (2) `isHoneypot === true` is a hard block that forces both `security` and `FINAL` to `0` (`F / CRITICAL`); (3) peak-to-current liquidity and exit-liquidity drawdowns apply a multiplicative gate $G \in [0.85, 1.00]$.

### Core capabilities

- Compute a deterministic 0-100 score across 5 pillars: Security (17%), Holders (28%), Activity (20%), Liquidity (25%) and Smart Money (10%)
- Force Security and final score to 0 (F / CRITICAL) immediately when isHoneypot === true
- Apply a peak-to-current liquidity and exit-liquidity drawdown gate (up to a 15% discount)
- Drop unavailable signals and re-normalize remaining weights while reporting exact per-pillar coverage
- Support Standard (2 calls, 51 CU) and Advanced (7 calls, provisional 181 CU) plus 0-CU local --rescore
- Serve identical scoring via CLI, token-dd-score binary, or POST /token-dd on birdeye-api

## When to use and not for

### Use when

- "Run a full due-diligence score on <SOLANA_MINT> and explain every deduction."
- "Give me a quick 51-CU standard DD rating on <SOLANA_MINT> before I spend more CU."
- "What is the DD grade, pillar coverage, and liquidity drawdown gate for <SOLANA_MINT>?"
- "Re-score saved run <RUN_ID> in standard mode or with 32 liquidity candles at 0 CU."

### Disambiguation

If the user asks to 'check a token' without stating whether they want a 0-100 composite score or a raw 30-CU contract checklist, ask: 'Do you want the 5-pillar 0-100 Due-Diligence Score (`skill-token-dd-score`, 51 or 181 CU) or a raw 30-CU contract checklist without scoring (`skill-token-security`)?'

### Not for

- A fast 30-CU contract-control checklist with no composite score: use `skill-token-security`.
- Inspecting contract controls alongside candlestick chart patterns without a composite score: use `skill-contract-dd`.
- Multi-token momentum discovery across Solana, BSC, Base, Ethereum, or Robinhood: use `skill-price-surge`.
- Scoring or profiling a trader wallet rather than a token mint: use `skill-wallet-score` or `skill-wallet-analysis`.

## Preflight

1. Verify local CLI credentials before any live call: `birdeye-cli config show --short` (`birdeyeConfigured: true`).
2. Preview the exact step plan and CU reservation offline at 0 CU: `birdeye-cli case skill-token-dd-score --address <SOLANA_ADDRESS> --dd-mode advanced --short --estimate-cu`.
3. Choose the narrowest mode that answers the question and pass `--max-cu <CU_BUDGET>` (ask the user first if `estimatedCu` exceeds their budget).

See [references/preflight.md](references/preflight.md) for credential setup and multi-command `workflow create` session caps.

## Inputs

| Parameter | Required | Default | Allowed values and notes |
| --- | :---: | --- | --- |
| `--address` | Yes | None | Solana token address; optional with --rescore |
| `--dd-mode` | No | `advanced` | standard \| advanced |
| `--top-n` | No | `50` | integer, >= 10, <= 50 |
| `--liq-resolution` | No | `15m` | 1m \| 5m \| 15m \| 30m \| 1h \| 4h \| 1D |
| `--liq-candles` | No | `96` | integer, >= 1, <= 100 |
| `--window-days` | No | `7` | integer, >= 1, <= 30 |
| `--from` | No | --to minus 7 days by default | Unix seconds; provide together with --to |
| `--to` | No | Current time | Unix seconds; provide together with --from |
| `--step-overrides` | No | `{}` | JSON object keyed by step ID; parameters validated by each endpoint |
| `--rescore` | No | None | Saved run ID, full JSON path or base64:JSON; zero API calls; cannot combine with --estimate-cu |
| `--chain` | No | `solana` | solana |
| `--format` | No | `json` | json \| table \| interface \| plain \| ui |
| `--short` | No | `false` | Flag |
| `--estimate-cu` | No | `false` | Flag; preview without API calls |
| `--max-cu` | No | None | Nonnegative integer CU budget |

## Execution flow, modes, and cost

### Pipeline at a glance

| Step | Operation / endpoint | Input from | Extracts / computes | Feeds into | Mode | CU |
| --- | --- | --- | --- | --- | --- | ---: |
| 1 · `overview` | `token.overview` (`GET /defi/token_overview?includes=money_flow`) | `--address` (frames `1m,5m,15m,30m,1h,2h,4h,24h`) | Holder count, market cap, liquidity, 24h trades/wallets/volume, multi-frame buy/sell USD, price/volume/wallet/liquidity % changes | `holders.holder_base`, `activity` (all 4 signals), `liquidity` fallback depth & valuation | `standard` & `advanced` | 21 (18 + 3) |
| 2 · `security` | `token.security` (`GET /defi/token_security`) | `--address` | `isHoneypot`, `ownerAddress`, `freezeAuthority`, `mutableMetadata`, `lpLocked`, `creatorPercentage`, `top10HolderPercent` | `security` pillar (6 active signals + honeypot hard block); `holders.conc_top10` fallback in `standard` | `standard` & `advanced` | 30 |
| 3 · `distribution` | `token.holder-distribution` (`GET /holder/v1/distribution`) | `--address`, `--top-n` (`10..50`, default `50`, `wallet` / `top` / `offset=0`) | Top wallet `percent_of_supply` shares -> exact `top1`, `top3`, `top5`, `top10` wallet concentration | `holders.conc_top1`, `conc_top3`, `conc_top10`, `holder_concentration` | `advanced` (default) | 30 |
| 4 · `profile` | `token.holder-profile` (`GET /token/v1/holder-profile`) | `--address` (`interval=1h`) | Labeled cohorts (`dev`, `sniper`, `bundler`, `smart_trader`, `whales`, `kol`): `holder_count`, `percent_of_supply`, 1h buy/sell USD | `holders.cohort_risk`, `sniper_density`; `smart_money` presence, quality, whale & KOL counts/shares | `advanced` (default) | 30 |
| 5 · `holders` | `token.holders` (`GET /defi/v3/token/holder`) | `--address` (`mode=wallet`, `get_holder_infos=true`, `limit=100`) | Up to 100 largest holder wallets with balances and holder net-worth/funding context | `top_holders` audit list in report & UI | `advanced` (default) | 30 |
| 6 · `flow` | `token.money-flow` (`POST /defi/v3/token/money-flow`) | `--address` (`smart_money`, `whales`, `kol` across `5m,1h,4h,24h`) | Per-tag net USD flow and 24h `smart_money` buy/sell transaction counts | `smart_money` (`sm_flow`, `whale`, `kol`) & `flow_evidence` | `advanced` (default) | 10 |
| 7 · `liquidity` | `token.liquidity-ohlc` (`GET /defi/v3/liquidity/ohlc/token`) | `--address`, `--liq-resolution` (default `15m`), `--liq-candles` (default `96`), `time=to` | Timestamped `close_liquidity_usd`, `close_exit_liquidity_usd`, `total_pairs` series | `liquidity` pillar (all 5 signals) & peak-to-current `drawdownGate` | `advanced` (default) | 30 (provisional) |

- **Total CU by mode**: Standard: 51 CU (2 calls). Advanced: provisional 181 CU (7 calls; Step 7 reserves 30 CU provisionally). Local `--rescore`: 0 CU (0 calls).
- **Stop rule**: Standard mode (`--dd-mode standard`) stops after Step 2 (`security`). Advanced mode (`--dd-mode advanced`, default) runs all 7 steps.

### Modes and cost

| Mode | Max API calls | Planned CU | Evidence produced |
| --- | --- | --- | --- |
| `advanced` (`--dd-mode advanced`, default) | 7 | 181 CU (provisional) | All 5 pillars (`security`, `holders`, `activity`, `liquidity`, `smart_money`) + liquidity/exit OHLC stability & drawdown gate. |
| `standard` (`--dd-mode standard`) | 2 | 51 CU | 4 pillars (`smart_money` omitted) from `overview` + `security` only; neutral gate $G = 1.00$ and partial holder/liquidity coverage. |
| Local re-score (`--rescore <runId-or-json>`) | 0 | 0 CU | Recomputes locally from saved SQLite or full JSON evidence with edited `--dd-mode`, `--top-n`, or `--liq-candles` (cannot fetch wider data). |

### Mode by step matrix

| Step | `standard` (51 CU) | `advanced` (181 CU, default) | Consequence when skipped |
| --- | :---: | :---: | --- |
| 1 · `overview` (`token.overview`) | ✅ | ✅ | Always runs; supplies Activity, holder count, market cap, and snapshot liquidity. |
| 2 · `security` (`token.security`) | ✅ | ✅ | Always runs; supplies Security signals, honeypot block, and Standard top-10 account fallback. |
| 3 · `distribution` (`token.holder-distribution`) | - | ✅ | `conc_top1` and `conc_top3` become `N/A`; `conc_top10` falls back to token-account `top10HolderPercent`. |
| 4 · `profile` (`token.holder-profile`) | - | ✅ | `cohort_risk`, `sniper_density`, and Smart Money cohort counts/shares become `N/A`. |
| 5 · `holders` (`token.holders`) | - | ✅ | `top_holders` enriched wallet table is empty (`[]`). |
| 6 · `flow` (`token.money-flow`) | - | ✅ | `smart_money` pillar is excluded entirely from final composition. |
| 7 · `liquidity` (`token.liquidity-ohlc`) | - | ✅ | Exit liquidity, `stability`, `trend`, and `pairs` become `N/A`; drawdown gate defaults to neutral $G = 1.00$. |

### Cost and budget

Standard reserves 51 CU; Advanced reserves 181 CU (Step 7 `token.liquidity-ohlc` reserves a provisional 30 CU from the DD spec, whereas upstream Birdeye docs describe dynamic resolution/lookback pricing). Re-scoring saved evidence via `birdeye-cli case skill-token-dd-score --rescore <RUN_ID>` or `token-dd-score --rescore <RUN_ID>` uses 0 API calls and 0 CU. Also available via `POST /token-dd` on `birdeye-api` (see `references/internal-api.md`).

For standalone HTTP automation via `birdeye-api` (`POST /token-dd` with caller-supplied `X-API-KEY`), read [references/internal-api.md](references/internal-api.md). Terminal usage runs in-process and needs no background server.

## How to run

1. **Estimate cost (0 API calls, 0 CU)**:
   ```bash
   birdeye-cli case skill-token-dd-score --address <SOLANA_ADDRESS> --dd-mode advanced --short --estimate-cu
   ```
2. **Confirm budget if needed**: when `estimatedCu` exceeds the user's explicit cap or switches into multi-subject hydration, state the call count and planned CU and confirm before spending credits.
3. **Execute with an explicit CU cap**:
   ```bash
   birdeye-cli case skill-token-dd-score --address <SOLANA_ADDRESS> --dd-mode advanced --short --max-cu <CU_BUDGET>
   ```
4. **Re-score saved evidence locally (0 API calls, 0 CU)**:
   ```bash
   birdeye-cli case skill-token-dd-score --rescore <RUN_ID_OR_FULL_JSON_PATH> --dd-mode advanced --top-n 25
   ```
   Local re-scoring recalculates pillar weights, `--top-n`, or `--liq-candles` against stored SQLite evidence without network traffic, and writes a new zero-CU run record.

Use `birdeye-cli case skill-token-dd-score --help` from any directory to inspect all flags.

## Conclusion logic

**Scoring model: Five-Pillar Mathematical Scoring and Drawdown Gate (`token-dd-reconstructed-v1`)**

### 1. Ramp primitives and pillar renormalization

Every continuous signal maps raw input $x$ onto $[0, 100]$ via smooth Hermite interpolation (in linear or $\log_{10}$ space):

$$t(x, a, b) = \operatorname{clamp}\!\left(\frac{x - a}{b - a},\, 0,\, 1\right), \qquad \operatorname{smooth}(x, a, b) = t^2(3 - 2t)$$

$$\operatorname{log\_ramp}(x, a, b) = \operatorname{smooth}\!\bigl(\log_{10}\max(x, \varepsilon),\, \log_{10} a,\, \log_{10} b\bigr), \qquad \operatorname{inv}(u) = 100(1 - u)$$

Within pillar $p$, signals with `null` inputs are dropped from the available set $\mathcal{A}_p \subseteq \mathcal{D}_p$ rather than zero-filled:

$$S_p = \frac{\sum_{i \in \mathcal{A}_p} w_i s_i}{\sum_{i \in \mathcal{A}_p} w_i}, \qquad \operatorname{Coverage}_p = \frac{\sum_{i \in \mathcal{A}_p} w_i}{\sum_{i \in \mathcal{D}_p} w_i}$$

### 2. Declared Solana pillar weights, drawdown gate, and final score

| Pillar $p$ | Declared weight $W_p$ | Sub-signals (declared weights) |
| --- | ---: | --- |
| `security` | $0.17$ | `mint_authority` ($0.20$), `creator_dump` ($0.20$), `freeze_authority` ($0.18$), `lp_lock` ($0.14$), `metadata` ($0.08$), `not_freezable` ($0.05$); `not_lst` ($0.03$) & `not_fake` ($0.02$) stay `N/A` |
| `holders` | $0.28$ | `conc_top1` ($0.23$), `holder_base` ($0.20$), `conc_top10` ($0.17$), `conc_top3` ($0.15$), `sniper_density` ($0.15$), `cohort_risk` ($0.10$) |
| `activity` | $0.20$ | `engagement` ($0.40$), `momentum` ($0.30$), `drawdown` ($0.20$), `buy_pressure` ($0.10$) |
| `liquidity` | $0.25$ | `depth` ($0.30$), `stability` ($0.25$, needs $\ge 8$ candles), `valuation` ($0.20$), `trend` ($0.15$), `pairs` ($0.10$) |
| `smart_money` | $0.10$ | `sm_flow` ($0.30$), `sm_presence` ($0.25$), `sm_quality` ($0.20$), `whale` ($0.15$), `kol` ($0.10$) *(omitted in `standard`)* |

Available pillars $\mathcal{P}_{\text{avail}}$ renormalize to $\tilde{W}_p = W_p / \sum_{q \in \mathcal{P}_{\text{avail}}} W_q$, yielding $\text{Base} = \sum_{p \in \mathcal{P}_{\text{avail}}} \tilde{W}_p S_p$. From the OHLC peak-to-current drawdowns $D_{\text{liq},\%} = 100(\max L - L_{\text{curr}})/\max L$ and $D_{\text{exit},\%} = 100(\max E - E_{\text{curr}})/\max E$:

$$G = 1 - \max\!\Bigl(0.10 \cdot \operatorname{smooth}(D_{\text{liq},\%},\, 20,\, 70),\; 0.15 \cdot \operatorname{smooth}(D_{\text{exit},\%},\, 20,\, 70)\Bigr) \in [0.85,\, 1.00]$$

$$\text{FINAL} = \begin{cases} 0 & \text{if } \texttt{isHoneypot} = \text{true} \\ \text{null} & \text{if } \mathcal{P}_{\text{avail}} = \varnothing \\ \text{Base} \times G & \text{otherwise} \end{cases}$$

### 3. Rating bands

`A+` $\ge 95$ (`HOT`) · `A` $\ge 85$ (`STRONG`) · `B+` $\ge 80$ (`OK`) · `B` $\ge 70$ (`FAIR`) · `C+` $\ge 65$ (`WATCH`) · `C` $\ge 55$ (`CAUTION`) · `D` $\ge 40$ (`RISKY`) · `E` $\ge 20$ (`HIGH RISK`) · `F` $< 20$ (`CRITICAL`). Full sub-signal equations are in [references/details.md](references/details.md).

Full step-by-step contracts, edge-case derivations, and official Birdeye endpoint documentation live in [references/details.md](references/details.md).

## Output and presentation

### What the answer must contain

Read the JSON envelope in this order: `meta.coverage` and `data.status` (`"complete-for-requested-scope"` on exit code `0`, or `"partial"` on exit code `5` when any check or step is incomplete), `data.missing`, `data.skillAnalysis.findings` (or `data.rows` on Price Surge / `data.metrics`), and `meta.cu`.

- Report `mode` (`standard` or `advanced`), `score.final`, `score.base`, `score.rating` (`A+`..`F`), `score.verdict`, and `hard_blocks` from `data.skillAnalysis.findings[0]`.
- List every included pillar's `score`, `coverage`, and `score.pillar_points` / `score.weights_used`, noting which signals drove the main deductions.
- Report `gate_detail` (`gate`, `liquidity_drawdown_pct`, `exit_drawdown_pct`, `binding`).
- List material `missing` signals (`N/A` items excluded from denominators) and `caveats` (including that Standard and Advanced scores are not comparable).
- Report `meta.runId` (for 0-CU `--rescore`), `meta.retrievedAt` (UTC), `meta.coverage`, and `meta.cu` (noting provisional OHLC CU in Advanced mode).

### Display template

Use this fixed section order:
1. **Headline verdict**: Token symbol/mint, `mode`, `FINAL / 100`, `Rating · Verdict`, `Base` score, `Gate` multiplier, and `hard_blocks` status.
2. **Pillar breakdown table**: `Pillar`, `Score (0-100)`, `Effective Weight`, `Points`, `Coverage %`, and `Top Deduction / Key Evidence`. *(Omit `smart_money` row in `standard` mode and note it was not evaluated.)*
3. **Supporting evidence highlights** *(omit subsections not fetched in `standard` mode)*: `holder_concentration` (`top1/3/5/10`), `liquidity_stats` (depth, exit depth, drawdown from peak), and `flow_evidence`.
4. **Missing checks & caveats**: material `N/A` signals, `meta.runId` for 0-CU `--rescore`, `meta.retrievedAt`, and `meta.cu`.

### Worked example

Illustrative example command and condensed output (values below are documentation illustrations from `packages/birdeye-skills/content/skill-content.json`, not live market quotes):

```bash
birdeye-cli case skill-token-dd-score --address pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn --dd-mode advanced --short --max-cu 300
```

```text
PUMP (pumpCm...Dfn) · Token Due-Diligence Score (advanced)
Score 79.0 / 100 · Rating B · FAIR
security   holders   activity   liquidity   smart money
   100        86        60         87            40
Liquidity drawdown 2.5% · no hard blocks
```

**How to read this output**: PUMP scored 79.0 / 100 (`B · FAIR`) in Advanced mode: Security (100), Holders (86), and Liquidity (87) were strong, while Smart Money (40) and Activity (60) pulled the base score down, with minimal peak liquidity drawdown (2.5%). Save `meta.runId` if you want to test narrower candle counts locally via `--rescore <RUN_ID>` at 0 CU.

## Rules and what this result does not prove

### Presentation rules

Follow [references/presentation.md](references/presentation.md) alongside these skill-specific rules:

- Never compare a `standard` score directly against an `advanced` score or against another token scored with materially different pillar `coverage`.
- Always disclose when `coverage < 1.0` on a pillar (note that `security` max coverage is `0.90 / 0.95` because `not_lst` and `not_fake` are always `N/A`).
- Frame `HOT` / `STRONG` / `CRITICAL` strictly as reconstructed research risk labels, never as buy or sell instructions.

### What this result does not prove

- An `A` or `A+` score does not guarantee contract safety, audited bytecode, locked LP immunity, or positive future returns.
- Excluded `N/A` signals (such as unknown `lp_lock` or `isHoneypot: null`) reduce `coverage` rather than proving those risks are absent.
- `cohort_risk` sums `dev + sniper + bundler` supply shares as a risk index; overlapping tags mean that sum is not deduplicated unique supply.
- Passing a historical `--to` anchor for OHLC candles does not turn `token.overview` or `token.security` into historical snapshots.

## Supported chains, limitations, and errors

Supported chains in this CLI: `solana`. Broader upstream Birdeye network coverage does not enable extra chains for this skill.

### Key limitations

- Standard and Advanced scores are not comparable
- Checks without data are left out of the score
- Advanced samples top holders, not every holder

### Execution notes

- Standard uses overview/security only; advanced adds holder, flow and liquidity evidence. Scores from different modes or coverage are not comparable.
- Advanced distribution covers 10–50 top wallets, holders one page of up to 100, and liquidity 1–100 candles. Labeled cohorts can overlap; these samples are not the full holder population.
- Liquidity OHLC reserves a provisional 30 CU, not a verified billing upper bound. Missing checks are excluded from scored coverage and cannot establish safety.
- Only the default scoring preset is available; canonical-mint, liquid-staking-token (LST) and pace checks and alternative presets are not included. Local re-scoring cannot fetch missing or wider-window evidence.

Live requests require a Birdeye key with access to every requested endpoint; coverage may be incomplete. Plans fetch bounded pages, not complete populations. CU estimates exclude retries and are not confirmed billing. Skills perform research, not trading, continuous monitoring or copy-trade backtesting.

### Skill-specific errors

- `INVALID_INPUT` (`top_n 10-50`): `--top-n` must stay within `10..50` (one distribution page).
- `INVALID_INPUT` (`--rescore` + `--estimate-cu`): omit `--estimate-cu` when re-scoring; `--rescore` already uses 0 API calls and 0 CU.
- `INVALID_INPUT` when re-scoring a `--short` export: `--rescore` requires a SQLite `runId` or an untruncated JSON export containing full `data.sources`.

For exit codes (`0`, `2`, `3`, `4`, `5`), rate-limit handling, and ledger uncertainty reconciliation, read [references/errors.md](references/errors.md).

## Related skills and references

### Related skills

| Skill | When to switch |
| --- | --- |
| `skill-token-security` | Need only a 1-call (30 CU) raw contract control checklist without scoring. |
| `skill-lp-analysis` | Need per-pool DEX distribution and individual pair activity rather than aggregate token liquidity candles. |
| `skill-smart-money-holders` | Need exact wallet addresses and PnL of `smart_trader` holders rather than cohort aggregates. |

### References

| File | When to read |
| --- | --- |
| [references/details.md](references/details.md) | Read when verifying official Birdeye endpoint contracts, exact mathematical derivations, edge-case rules, or JSON output paths. |
| [references/preflight.md](references/preflight.md) | Read when setting up credentials, estimating CU, enforcing `--max-cu`, or sharing a multi-command `workflow create` budget. |
| [references/presentation.md](references/presentation.md) | Read when formatting percentages, missing/unknown fields, overlapping windows, or pagination disclosures. |
| [references/errors.md](references/errors.md) | Read when handling exit code `5` (`partial`), `CU_BUDGET_EXCEEDED`, `RATE_LIMIT`, or upstream HTTP errors. |
| [references/glossary.md](references/glossary.md) | Read when clarifying Birdeye terms (CU, BDS plan tiers, x402, cohort labels, authorities, and FDV). |
| [references/internal-api.md](references/internal-api.md) | Read when integrating the standalone `birdeye-api` HTTP wrapper (`X-API-KEY` forwarding, snake_case inputs, and partial HTTP 200 responses). |

## API calls, cost and plan

<!-- Generated by scripts/sync.mjs from `birdeye-cli case --estimate-cu`; do not edit. -->

With default options and a sample input (`--address So11111111111111111111111111111111111111112`) this skill makes **7 requests** for an estimated **181 CU**. Running it needs the **Lite** plan or higher (the most demanding call above). Options such as `--limit`, `--scan-limit` or `--depth` change the cost: always run `--estimate-cu` for the real inputs.

| Step | CLI operation | Birdeye route | Est. CU | Lowest plan |
| --- | --- | --- | --- | --- |
| 1 | `token.overview` | `GET /defi/token_overview` | 21 | Standard |
| 2 | `token.security` | `GET /defi/token_security` | 30 | Lite |
| 3 | `token.holder-distribution` | `GET /holder/v1/distribution` | 30 | Lite |
| 4 | `token.holder-profile` | `GET /token/v1/holder-profile` | 30 | Standard |
| 5 | `token.holders` | `GET /defi/v3/token/holder` | 30 | Standard |
| 6 | `token.money-flow` | `POST /defi/v3/token/money-flow` | 10 | Lite |
| 7 | `token.liquidity-ohlc` | `GET /defi/v3/liquidity/ohlc/token` | 30 | Lite |

## Safety rules

- Before running, follow [references/preflight.md](references/preflight.md): CLI installed, key configured, plan covers the calls, estimate shown, budget approved.
- Never ask for, accept or store an API key, wallet private key or seed phrase in chat. The key stays in `BIRDEYE_API_KEY` or `birdeye-cli config init`.
- Read-only research: never place trades or present results as buy/sell advice.
- Do not spend CU above the approved `--max-cu`. If any payment would happen (for example x402 pay-per-request), state the price and get explicit confirmation first.
- Present results per [references/presentation.md](references/presentation.md); handle failures with [references/errors.md](references/errors.md); terms are in [references/glossary.md](references/glossary.md).
