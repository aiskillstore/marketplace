---
name: skill-rugcheck-audit
description: "Review a Solana token's rug-risk evidence across contract controls, top-20 holders, labeled holder cohorts and measured 4h liquidity history, listing unverified checks explicitly."
---

<!-- Generated from src/workflows/skill-rugcheck-audit/definition.ts, packages/birdeye-skills/content/skill-content.json, and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# RugCheck Audit

Gathers Birdeye token overview, contract security, top-20 holder wallets, labeled holder cohorts, and 4h historical USD liquidity snapshots (/defi/v3/liquidity/history/token) to audit rug-risk evidence without calling RugCheck.org or fabricating safety verdicts.

- **Runtime requirement**: Requires the separately installed `birdeye-cli` (Node.js >=22.16) and configured Birdeye credentials.
- **Executable CLI recipe**: `birdeye-cli case skill-rugcheck-audit`
- **Supported chains**: `solana`

## Concept and core capabilities

Evaluate rug-pull exposure from measured on-chain observations rather than price-drop proxies. Across 5 fixed steps (258 CU), the skill pairs Solana authority checks (`security`) with top-20 wallet balances (`holders`), labeled risk cohorts (`profile`: `dev`, `sniper`, `bundler`, `insider`), and actual `liquidity_usd` snapshots (`liquidity` at 4h resolution over `--window-days`, default 7d). It computes exact first-to-last percentage change in USD liquidity when $\ge 2$ snapshots exist, keeps unverified honeypot simulation and LP-lock checks explicitly listed in `missing`, and clarifies that it uses Birdeye Data Services exclusively (not RugCheck.org).

### Core capabilities

- Inspect Solana mint and freeze controls and top-10 token-account share from Birdeye security data
- Combine a 20-wallet holder page with labeled cohort shares (dev, sniper, bundler, insider)
- Measure actual USD liquidity percentage change across 4h historical liquidity snapshots (up to 100 points)
- Report honeypot simulation and independent LP-lock verification as unavailable rather than safe

## When to use and not for

### Use when

- "Audit <SOLANA_MINT> for rug-pull risk and check whether liquidity dropped this week."
- "Inspect contract authorities, dev/sniper/bundler cohorts, and 7-day liquidity history on <SOLANA_MINT>."
- "Check top-20 holders and historical USD liquidity changes on <SOLANA_MINT>."

### Disambiguation

If the user asks for a 'quick rug check' and wants minimal CU cost without historical liquidity snapshots, ask: 'Do you want the 30-CU single-call security checklist (`skill-token-security`) or the 258-CU audit including cohorts and 4h liquidity history (`skill-rugcheck-audit`)?'

### Not for

- Querying third-party RugCheck.org scores orlocker registries (this skill uses Birdeye APIs only).
- A fast 30-CU contract flag check without liquidity history: use `skill-token-security`.
- A 0-100 five-pillar composite score with 15m liquidity OHLC stability and 0-CU re-scoring: use `skill-token-dd-score`.
- Per-pool DEX breakdown and individual pair 24h volume: use `skill-lp-analysis`.

## Preflight

1. Verify local CLI credentials before any live call: `birdeye-cli config show --short` (`birdeyeConfigured: true`).
2. Preview the exact step plan and CU reservation offline at 0 CU: `birdeye-cli case skill-rugcheck-audit --address <SOLANA_ADDRESS> --short --estimate-cu`.
3. Choose the narrowest mode that answers the question and pass `--max-cu <CU_BUDGET>` (ask the user first if `estimatedCu` exceeds their budget).

See [references/preflight.md](references/preflight.md) for credential setup and multi-command `workflow create` session caps.

## Inputs

| Parameter | Required | Default | Allowed values and notes |
| --- | :---: | --- | --- |
| `--address` | Yes | None | Solana token address |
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
| 1 · `overview` | `token.overview` (`GET /defi/token_overview`) | `--address` | Current price, market cap, FDV, snapshot USD liquidity, and 24h volume | `data.metrics[0]` market baseline | Default (single mode) | 18 |
| 2 · `security` | `token.security` (`GET /defi/token_security`) | `--address` | Solana `mintable` / `freezeable` status + basis, `mutableMetadata`, `top10HolderPercent` | `security-evidence` finding | Default | 30 |
| 3 · `holders` | `token.holders` (`GET /defi/v3/token/holder`) | `--address` (`mode=wallet`, `limit=20`) | Top 20 holder wallets and raw/UI token balances | `data.sources` & holder concentration metrics | Default | 30 |
| 4 · `profile` | `token.holder-profile` (`GET /token/v1/holder-profile`) | `--address` (`interval=1h`) | Labeled cohorts (`dev`, `sniper`, `bundler`, `insider`, `smart_trader`, `whales`, `kol`) counts & supply % | Cohort metrics in `data.metrics` | Default | 30 |
| 5 · `liquidity` | `token.liquidity-history` (`GET /defi/v3/liquidity/history/token`) | `--address`, `resolution=4h`, `time=to`, `count = min(100, ceil((to - from)/14400))` | Timestamped `liquidity_usd` snapshots -> `liquidityChangePct` across the window | `liquidity-change` finding | Default | 150 (provisional 4h max tier) |

- **Total CU by mode**: 258 CU before retries (108 CU fixed across Steps 1-4 + 150 CU provisional reservation for `4h` liquidity history; editing Step 5 resolution to `1m` or `1D` changes Step 5 reservation to 60 CU or 600 CU).
- **Stop rule**: Runs all 5 steps sequentially unless halted early by budget, auth failure, or policy gate.

### Modes and cost

| Mode | Max API calls | Planned CU | Evidence produced |
| --- | --- | --- | --- |
| Default (`--window-days 7`, `4h` liquidity snapshots) | 5 | 258 CU (provisional) | Overview + contract controls + top-20 wallets + labeled cohorts + up to 100 4h liquidity snapshots. |

### Mode by step matrix

| Step | Default (5 steps, 258 CU) | Consequence when skipped |
| --- | :---: | --- |
| 1-4 · `overview`, `security`, `holders`, `profile` | ✅ | Core identity, authority, top-20 wallet, and labeled cohort evidence (108 CU combined). |
| 5 · `liquidity` (`token.liquidity-history`) | ✅ | Reserves $3 \times \text{base}$ CU (`150 CU` at `4h`); required to measure `liquidityChangePct` without price proxies. |

### Cost and budget

Step 5 (`token.liquidity-history`) reserves $3 \times \text{base}$ CU (the maximum $>100$-day lookback multiplier for `count <= 100`: `150 CU` at `4h`), while upstream Birdeye bills `50 CU` ($<1$d) or `75 CU` ($1\text{--}100$d). Pass `--max-cu 260` (or higher if allowing retries) so Step 5 is not cut off after spending 108 CU on Steps 1-4.

## How to run

1. **Estimate cost (0 API calls, 0 CU)**:
   ```bash
   birdeye-cli case skill-rugcheck-audit --address <SOLANA_ADDRESS> --short --estimate-cu
   ```
2. **Confirm budget if needed**: when `estimatedCu` exceeds the user's explicit cap or switches into multi-subject hydration, state the call count and planned CU and confirm before spending credits.
3. **Execute with an explicit CU cap**:
   ```bash
   birdeye-cli case skill-rugcheck-audit --address <SOLANA_ADDRESS> --short --max-cu <CU_BUDGET>
   ```
4. **Inspect or audit without re-fetching (0 CU)**:
   Review full untruncated evidence from the local SQLite store via `birdeye-cli history` or check session spend via `birdeye-cli usage` instead of repeating paid API calls.

Use `birdeye-cli case skill-rugcheck-audit --help` from any directory to inspect all flags.

## Conclusion logic

**Decision rules: Authority, Cohort, and Measured Liquidity-Change Rules**

### 1. Historical liquidity change equation

Given valid sorted snapshots $(t_0, L_0), \dots, (t_{m-1}, L_{m-1})$ from `/defi/v3/liquidity/history/token` with $m \ge 2$ and $L_0 > 0$ (evaluated in exact `BigNumber` decimal arithmetic):

$$\Delta L_{\%} = \left(\frac{L_{m-1}}{L_0} - 1\right) \times 100$$

If $m < 2$ or $L_0 \le 0$, `liquidityChangePct` is `null` and `missing` records `Need at least two liquidity snapshots`.

### 2. Authority & non-overlapping cohort discipline

- **Authorities**: explicit booleans take precedence; on Solana, present `ownerAddress: null` / `freezeAuthority: null` (or all-ones freeze sentinel) means inactive, while absent properties stay `null` (`unknown`).
- **Cohorts**: `dev`, `sniper`, `bundler`, and `insider` shares from `holder-profile` are reported individually and never summed into a single percentage because wallets can hold multiple Birdeye tags.
- **No synthetic Safe verdict**: `compositeSafetyScore` stays `null`, and unverified honeypot/LP-lock checks are always listed in `missing`.

Full step-by-step contracts, edge-case derivations, and official Birdeye endpoint documentation live in [references/details.md](references/details.md).

## Output and presentation

### What the answer must contain

Read the JSON envelope in this order: `meta.coverage` and `data.status` (`"complete-for-requested-scope"` on exit code `0`, or `"partial"` on exit code `5` when any check or step is incomplete), `data.missing`, `data.skillAnalysis.findings` (or `data.rows` on Price Surge / `data.metrics`), and `meta.cu`.

- Clarify upfront that data comes from Birdeye Data Services (not RugCheck.org).
- Report `mintable`, `freezeable` (with basis), `mutableMetadata`, and top-10 token-account share (`top10AccountShare * 100`).
- Summarize top-20 holder concentration and labeled risk cohorts (`dev`, `sniper`, `bundler`, `insider`) from `data.metrics` without summing overlapping cohort percentages.
- Report `liquidityChangePct` and `snapshots` count across the observation window from the `liquidity-change` finding.
- List unverified checks (`missing`, including honeypot simulation and independent LP-lock verification), `meta.retrievedAt`, and `meta.cu`.

### Display template

Use this fixed section order:
1. **Audit scope & controls**: symbol/mint, Birdeye-only data note, mint authority, freeze authority, mutable metadata, and current USD liquidity.
2. **Holders & labeled cohorts**: top-10 token-account share, top holder wallets (from 20-row sample), and individual `dev`, `sniper`, `bundler`, `insider` cohort counts/shares.
3. **Liquidity history**: window, `snapshots` count, and `liquidityChangePct` (with note that USD drops can reflect price movement as well as LP changes).
4. **Unverified checks & CU footer**: explicit gaps (honeypot simulation, LP-lock verification), `meta.retrievedAt`, and `meta.cu`.

### Worked example

Illustrative example command and condensed output (values below are documentation illustrations from `packages/birdeye-skills/content/skill-content.json`, not live market quotes):

```bash
birdeye-cli case skill-rugcheck-audit --address pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn --short --max-cu 300
```

```text
PUMP (pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn) · RugCheck Audit
Mint authority: unknown · Freeze authority: unknown
Top 10 token accounts hold 59.4%
Liquidity over 7 days (42 snapshots): -3.1%
Honeypot and LP lock: not available
```

**How to read this output**: Over 42 4h snapshots (7 days), PUMP's aggregate USD liquidity shifted -3.1%, while top-10 token accounts held 59.4% and mint/freeze fields were unknown in that sample. Exit code `5` (`partial`) is expected because honeypot simulation and independent LP-lock verification remain outside Birdeye's snapshot endpoints.

## Rules and what this result does not prove

### Presentation rules

Follow [references/presentation.md](references/presentation.md) alongside these skill-specific rules:

- Never state or imply that this skill queried RugCheck.org.
- Parse stdout JSON when CLI exits `5` (`partial`); `security-evidence` intentionally marks unverified honeypot/LP-lock checks as `missing`.

### What this result does not prove

- A negative `liquidityChangePct` does not prove the creator removed liquidity; token or SOL price declines also reduce USD pool value.
- Stable historical liquidity does not prove LP tokens are locked; an unlocked pool can be drained in a single future block.
- `0%` `dev` cohort holding does not prove insiders exited if tokens were distributed to unlabeled wallets.
- Absence of red flags does not establish sellability (no swap/honeypot simulation is executed).

## Supported chains, limitations, and errors

Supported chains in this CLI: `solana`. Broader upstream Birdeye network coverage does not enable extra chains for this skill.

### Key limitations

- Uses Birdeye data; not a RugCheck.org integration
- No honeypot simulation or LP-lock verification
- A drop in USD liquidity doesn't prove an LP pull

### Execution notes

- Uses Birdeye, not RugCheck.org. Honeypot simulation and independent LP-lock verification are unavailable; unknown controls are not passed checks.
- Default holder evidence is one 20-row page plus labeled cohorts. Liquidity history takes at most 100 snapshots; at least two are required for a change calculation. Cohorts can overlap.
- USD liquidity changes do not prove LP withdrawal; price falls are never substituted for liquidity history. Liquidity-history CU uses a conservative resolution/lookback estimate, not confirmed billing.

Live requests require a Birdeye key with access to every requested endpoint; coverage may be incomplete. Plans fetch bounded pages, not complete populations. CU estimates exclude retries and are not confirmed billing. Skills perform research, not trading, continuous monitoring or copy-trade backtesting.

### Skill-specific errors

- Exit code `5` (`partial`): expected because honeypot simulation and LP-lock verification are always disclosed in `missing`.
- `CU_BUDGET_EXCEEDED` at Step 5: `token.liquidity-history` reserves 150 CU (`4h`) or 600 CU (`1D`); budget at least 260 CU for default runs.

For exit codes (`0`, `2`, `3`, `4`, `5`), rate-limit handling, and ledger uncertainty reconciliation, read [references/errors.md](references/errors.md).

## Related skills and references

### Related skills

| Skill | When to switch |
| --- | --- |
| `skill-lp-analysis` | Break liquidity down by individual DEX pools and inspect specific pair 24h volumes. |
| `skill-token-security` | Check transfer-fee basis points and provider-reported `isHoneypot`/`lpLocked` flags in 30 CU. |
| `skill-token-dd-score` | Compute a 0-100 composite risk score with 15m exit-liquidity drawdown gating. |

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

With default options and a sample input (`--address So11111111111111111111111111111111111111112`) this skill makes **5 requests** for an estimated **258 CU**. Running it needs the **Lite** plan or higher (the most demanding call above). Options such as `--limit`, `--scan-limit` or `--depth` change the cost: always run `--estimate-cu` for the real inputs.

| Step | CLI operation | Birdeye route | Est. CU | Lowest plan |
| --- | --- | --- | --- | --- |
| 1 | `token.overview` | `GET /defi/token_overview` | 18 | Standard |
| 2 | `token.security` | `GET /defi/token_security` | 30 | Lite |
| 3 | `token.holders` | `GET /defi/v3/token/holder` | 30 | Standard |
| 4 | `token.holder-profile` | `GET /token/v1/holder-profile` | 30 | Standard |
| 5 | `token.liquidity-history` | `GET /defi/v3/liquidity/history/token` | 150 | Lite |

## Safety rules

- Before running, follow [references/preflight.md](references/preflight.md): CLI installed, key configured, plan covers the calls, estimate shown, budget approved.
- Never ask for, accept or store an API key, wallet private key or seed phrase in chat. The key stays in `BIRDEYE_API_KEY` or `birdeye-cli config init`.
- Read-only research: never place trades or present results as buy/sell advice.
- Do not spend CU above the approved `--max-cu`. If any payment would happen (for example x402 pay-per-request), state the price and get explicit confirmation first.
- Present results per [references/presentation.md](references/presentation.md); handle failures with [references/errors.md](references/errors.md); terms are in [references/glossary.md](references/glossary.md).
