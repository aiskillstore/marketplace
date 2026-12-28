---
name: skill-contract-dd
description: "Check a Solana token's contract controls, top-10 wallet concentration and optional candlestick pattern, keeping missing controls unknown without emitting a synthetic safety score."
---

<!-- Generated from src/workflows/skill-contract-dd/definition.ts, packages/birdeye-skills/content/skill-content.json, and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Contract Due-Diligence Score

Combines token overview (/defi/token_overview), Solana contract security (/defi/token_security), top-10 wallet distribution (/holder/v1/distribution), and optional closed-candle pattern analysis (/defi/v3/ohlcv) into an evidence-first report with compositeSafetyScore fixed to null.

- **Runtime requirement**: Requires the separately installed `birdeye-cli` (Node.js >=22.16) and configured Birdeye credentials.
- **Executable CLI recipe**: `birdeye-cli case skill-contract-dd`
- **Supported chains**: `solana`

## Concept and core capabilities

Inspect a Solana token's contract authorities, wallet concentration, and chart behavior together without hiding missing checks behind a fake 'Safe' score. Steps 1-3 (`overview`, `security`, `distribution`) cost 78 CU and separate token-account concentration (`security.top10HolderPercent`) from owner-wallet concentration (`distribution` top-10 wallets). Step 4 (`candles`, 100 CU) adds the closed-candle pattern classifier and can be skipped via `--skip-kline`. Because honeypot simulation and independent LP-lock verification are not performed by these endpoints, `security-evidence` explicitly reports those checks in `missing` and sets `compositeSafetyScore: null` (resulting in `partial` coverage / exit code `5` by design).

### Core capabilities

- Combine token overview, Solana mint/freeze authority resolution and top-10 wallet distribution
- Classify closed OHLCV candles into 11 chart patterns with a 0-100 heuristic pattern score
- Support --skip-kline to drop the 100 CU candle request and run contract + ownership checks in 78 CU
- Keep missing honeypot, LP-lock and authority fields explicitly unknown with compositeSafetyScore = null

## When to use and not for

### Use when

- "Check the contract controls, top-10 wallet concentration, and chart pattern of <SOLANA_MINT>."
- "Review contract authorities and top-10 wallet holders on <SOLANA_MINT> without candles to save 100 CU."
- "Compare token-account concentration vs. top-10 wallet concentration on <SOLANA_MINT>."

### Disambiguation

If the user asks for a 'due diligence score' (expecting a 0-100 letter grade), ask: 'Do you want the 0-100 five-pillar rating (`skill-token-dd-score`) or an unscored contract + top-10 wallet + chart evidence report (`skill-contract-dd`)?'

### Not for

- A 0-100 composite risk score and `A+` to `F` rating: use `skill-token-dd-score`.
- A single-call (30 CU) contract control check without distribution or candles: use `skill-token-security`.
- Historical 4h USD liquidity tracking alongside labeled holder cohorts: use `skill-rugcheck-audit` or `skill-lp-analysis`.

## Preflight

1. Verify local CLI credentials before any live call: `birdeye-cli config show --short` (`birdeyeConfigured: true`).
2. Preview the exact step plan and CU reservation offline at 0 CU: `birdeye-cli case skill-contract-dd --address <SOLANA_ADDRESS> --short --estimate-cu`.
3. Choose the narrowest mode that answers the question and pass `--max-cu <CU_BUDGET>` (ask the user first if `estimatedCu` exceeds their budget).

See [references/preflight.md](references/preflight.md) for credential setup and multi-command `workflow create` session caps.

## Inputs

| Parameter | Required | Default | Allowed values and notes |
| --- | :---: | --- | --- |
| `--address` | Yes | None | Solana token address |
| `--skip-kline` | No | `false` | Flag |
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
| 1 · `overview` | `token.overview` (`GET /defi/token_overview`) | `--address` | Token identity, price, market cap, liquidity, 24h volume, and price change | `data.metrics` market snapshot & policy gate | Default & `--skip-kline` | 18 |
| 2 · `security` | `token.security` (`GET /defi/token_security`) | `--address` | `mintable` (`ownerAddress`), `freezeable` (`freezeAuthority`), `mutableMetadata`, `top10AccountShare` | `security-evidence` finding & `data.metrics` | Default & `--skip-kline` | 30 |
| 3 · `distribution` | `token.holder-distribution` (`GET /holder/v1/distribution`) | `--address` (`mode=top`, `top_n=10`, `address_type=wallet`) | Top-10 owner wallets, token balances, and wallet-level `percent_of_supply` | `data.metrics` & `data.sources` | Default & `--skip-kline` | 30 |
| 4 · `candles` | `market.ohlcv` (`GET /defi/v3/ohlcv`) | `--address`, `--resolution` (default `15m`), `--window-days` (default `7`) or `--from/--to` | 11-pattern closed-candle classification, `0-100` chart heuristic score, support/resistance | `kline` finding in `data.skillAnalysis.findings` | Default (omitted with `--skip-kline`) | 100 (provisional) |

- **Total CU by mode**: Default: 178 CU (4 calls, including 100 CU provisional OHLCV). With `--skip-kline`: 78 CU (3 calls).
- **Stop rule**: Passing `--skip-kline` stops after Step 3 (`distribution`), saving 100 CU. Default mode runs all 4 steps.

### Modes and cost

| Mode | Max API calls | Planned CU | Evidence produced |
| --- | --- | --- | --- |
| Default (with candles) | 4 | 178 CU (provisional) | Market snapshot + contract authorities + top-10 wallet distribution + closed-candle chart pattern. |
| Contract & ownership only (`--skip-kline`) | 3 | 78 CU | Market snapshot + contract authorities + top-10 wallet distribution (saves 100 CU). |

### Mode by step matrix

| Step | Default (178 CU) | `--skip-kline` (78 CU) | Consequence when skipped |
| --- | :---: | :---: | --- |
| 1 · `overview` (`token.overview`) | ✅ | ✅ | Always runs. |
| 2 · `security` (`token.security`) | ✅ | ✅ | Always runs. |
| 3 · `distribution` (`token.holder-distribution`) | ✅ | ✅ | Always runs. |
| 4 · `candles` (`market.ohlcv`) | ✅ | - | `kline` pattern finding, support/resistance, and drawdown metrics are omitted. |

### Cost and budget

Use `--skip-kline` whenever the user asks strictly about contract controls and holder concentration: it cuts reserved cost by 56% (178 CU -> 78 CU) and avoids the 5,000-interval OHLCV window constraint.

## How to run

1. **Estimate cost (0 API calls, 0 CU)**:
   ```bash
   birdeye-cli case skill-contract-dd --address <SOLANA_ADDRESS> --short --estimate-cu
   ```
2. **Confirm budget if needed**: when `estimatedCu` exceeds the user's explicit cap or switches into multi-subject hydration, state the call count and planned CU and confirm before spending credits.
3. **Execute with an explicit CU cap**:
   ```bash
   birdeye-cli case skill-contract-dd --address <SOLANA_ADDRESS> --short --max-cu <CU_BUDGET>
   ```
4. **Inspect or audit without re-fetching (0 CU)**:
   Review full untruncated evidence from the local SQLite store via `birdeye-cli history` or check session spend via `birdeye-cli usage` instead of repeating paid API calls.

Use `birdeye-cli case skill-contract-dd --help` from any directory to inspect all flags.

## Conclusion logic

**Decision rules: Authority Resolution and Scope-Separated Concentration**

### 1. Solana authority resolution (`securityControls`)

Explicit provider booleans (`mintable` / `isMintable`, `freezeable`) take precedence. When absent on Solana, authority fields resolve deterministically:

$$\text{active}(\texttt{auth}) = \begin{cases} \text{false (inactive / revoked)} & \text{if property exists and } \texttt{auth} = \text{null} \text{ (or all-ones } \texttt{111...111} \text{ for freeze)} \\ \text{true (active)} & \text{if property is a valid 32-byte Solana Base58 address} \\ \text{null (unknown)} & \text{if property is absent or malformed} \end{cases}$$

### 2. Concentration scope separation

- **Token-account share**: $S_{\text{acct},10} = 100 \times \texttt{security.top10HolderPercent}$ (fraction $\to \%$).
- **Owner-wallet share**: $S_{\text{wallet},10} = \texttt{distribution.summary.percent\_of\_supply}$ (already $0..100\%$, `address_type = "wallet"`).
- `compositeSafetyScore` is always `null` because bytecode auditing, sell simulation, and LP-lock verification are outside these steps. When Step 4 runs, closed candles follow the 11-pattern classifier in [references/details.md](references/details.md).

Full step-by-step contracts, edge-case derivations, and official Birdeye endpoint documentation live in [references/details.md](references/details.md).

## Output and presentation

### What the answer must contain

Read the JSON envelope in this order: `meta.coverage` and `data.status` (`"complete-for-requested-scope"` on exit code `0`, or `"partial"` on exit code `5` when any check or step is incomplete), `data.missing`, `data.skillAnalysis.findings` (or `data.rows` on Price Surge / `data.metrics`), and `meta.cu`.

- Report `mintable`, `mintBasis`, `freezeable`, `freezeBasis`, and `mutableMetadata` from `security-evidence` and `data.metrics`.
- Report both `top10AccountShare` (`token.security`, converted to `%`) and top-10 wallet concentration (`token.holder-distribution`), distinguishing accounts from wallets.
- Summarize market snapshot (`priceUsd`, `liquidityUsd`, `volume24hUsd`) from `data.metrics[0]`.
- When `--skip-kline` was not used, report the `kline` finding (`pattern`, `score`, `trend`, `drawdown`, `observedSupport`, `observedResistance`).
- State explicitly that `compositeSafetyScore` is `null` and honeypot/LP-lock checks are unverified, plus `meta.retrievedAt` and `meta.cu`.

### Display template

Use this fixed section order:
1. **Market & contract controls**: symbol/mint, price, liquidity, 24h volume, mint authority status + basis, freeze authority status + basis, and mutable metadata.
2. **Ownership concentration**: top-10 owner wallets (`distribution`) vs. top-10 token accounts (`security`), with top holder rows.
3. **Chart context** *(omit when `--skip-kline` is set)*: candle resolution/window, `pattern`, heuristic `score / 100`, `drawdown`, support, and resistance.
4. **Unverified checks & CU footer**: explicit note that honeypot simulation, source-code audit, and LP locks are not verified (`compositeSafetyScore: null`), `meta.retrievedAt`, and `meta.cu`.

### Worked example

Illustrative example command and condensed output (values below are documentation illustrations from `packages/birdeye-skills/content/skill-content.json`, not live market quotes):

```bash
birdeye-cli case skill-contract-dd --address pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn --short --max-cu 300
```

```text
PUMP (pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn) · Contract Due-Diligence Score
Mint authority: unknown · Freeze authority: unknown
Top 10 token accounts hold 59.4%
Price pattern (15m, 7d): bounce_off_lows · trend flat · drawdown 25.1%
Honeypot and LP lock: not available · no safety score
```

**How to read this output**: Top-10 token accounts hold 59.4% of PUMP while mint and freeze authorities were unknown in that fixture, and 15m candles over 7d showed `bounce_off_lows` after a 25.1% drawdown. Positive bounce price action never substitutes for missing authority, honeypot, or LP-lock evidence.

## Rules and what this result does not prove

### Presentation rules

Follow [references/presentation.md](references/presentation.md) alongside these skill-specific rules:

- Treat CLI exit code `5` as expected output on this skill and parse stdout JSON normally.
- Never infer contract safety from a high candlestick `kline.score`.

### What this result does not prove

- Revoked mint and freeze authorities do not rule out Token-2022 transfer hooks, extreme transfer fees, or unlocked LP rug pulls.
- A bullish candlestick pattern (`uptrend_channel` or `bounce_off_lows`) provides zero evidence that selling works for non-whitelisted wallets.
- Top-10 wallet share below 50% does not rule out coordinated sniper or bundler wallets split across >10 addresses.
- This skill does not inspect Rust/Anchor program source code or on-chain LP locker contracts.

## Supported chains, limitations, and errors

Supported chains in this CLI: `solana`. Broader upstream Birdeye network coverage does not enable extra chains for this skill.

### Key limitations

- No source-code audit, sell simulation or LP-lock check
- No safety score; missing controls stay unknown
- Candle check needs at least 8 closed candles

### Execution notes

- Uses Birdeye observations, a top-ten wallet distribution and optional candles; it does not audit source code, simulate selling, or independently verify LP locks.
- No Safe tier or composite safety score is produced. Missing controls remain unknown, and price action cannot establish contract safety.
- Candles use closed observations with a maximum 5000-interval request window; at least eight valid closed candles are needed for a pattern. --skip-kline omits that evidence and its CU.

Live requests require a Birdeye key with access to every requested endpoint; coverage may be incomplete. Plans fetch bounded pages, not complete populations. CU estimates exclude retries and are not confirmed billing. Skills perform research, not trading, continuous monitoring or copy-trade backtesting.

### Skill-specific errors

- Exit code `5` (`meta.coverage: "partial"`): normal behavior because honeypot/LP-lock verification is intentionally flagged in `missing`; read stdout JSON.
- `INVALID_INPUT` (`Candle window exceeds 5000 intervals`): pass `--skip-kline`, shorten `--window-days`, or choose `1H` / `4H` resolution.

For exit codes (`0`, `2`, `3`, `4`, `5`), rate-limit handling, and ledger uncertainty reconciliation, read [references/errors.md](references/errors.md).

## Related skills and references

### Related skills

| Skill | When to switch |
| --- | --- |
| `skill-token-dd-score` | User wants an actual 0-100 composite score (`A+` to `F`) across 5 pillars. |
| `skill-token-security` | User wants all 9 normalized security checks (including transfer fees & reported LP/honeypot flags) in 30 CU. |
| `skill-rugcheck-audit` | User wants labeled holder cohorts (`dev`, `sniper`, `bundler`) and 4h USD liquidity history instead of price candles. |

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

With default options and a sample input (`--address So11111111111111111111111111111111111111112`) this skill makes **4 requests** for an estimated **178 CU**. Running it needs the **Lite** plan or higher (the most demanding call above). Options such as `--limit`, `--scan-limit` or `--depth` change the cost: always run `--estimate-cu` for the real inputs.

| Step | CLI operation | Birdeye route | Est. CU | Lowest plan |
| --- | --- | --- | --- | --- |
| 1 | `token.overview` | `GET /defi/token_overview` | 18 | Standard |
| 2 | `token.security` | `GET /defi/token_security` | 30 | Lite |
| 3 | `token.holder-distribution` | `GET /holder/v1/distribution` | 30 | Lite |
| 4 | `market.ohlcv` | `GET /defi/v3/ohlcv` | 100 | Standard |

## Safety rules

- Before running, follow [references/preflight.md](references/preflight.md): CLI installed, key configured, plan covers the calls, estimate shown, budget approved.
- Never ask for, accept or store an API key, wallet private key or seed phrase in chat. The key stays in `BIRDEYE_API_KEY` or `birdeye-cli config init`.
- Read-only research: never place trades or present results as buy/sell advice.
- Do not spend CU above the approved `--max-cu`. If any payment would happen (for example x402 pay-per-request), state the price and get explicit confirmation first.
- Present results per [references/presentation.md](references/presentation.md); handle failures with [references/errors.md](references/errors.md); terms are in [references/glossary.md](references/glossary.md).
