---
name: skill-token-security
description: "Check a Solana token's contract risks (mint and freeze authority, mutable metadata, transfer fees, creator holding, and provider-reported honeypot and LP-lock flags) with each check marked observed or unknown."
---

<!-- Generated from src/workflows/skill-token-security/definition.ts, packages/birdeye-skills/content/skill-content.json, and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Token Security Check

Executes a single Birdeye Token Security call (/defi/token_security) for a Solana mint and normalizes 9 contract, fee, and supply-concentration checks into an observed-vs-unknown table without inventing a safety score.

- **Runtime requirement**: Requires the separately installed `birdeye-cli` (Node.js >=22.16) and configured Birdeye credentials.
- **Executable CLI recipe**: `birdeye-cli case skill-token-security`
- **Supported chains**: `solana`

## Concept and core capabilities

Answer 'does this Solana mint have active mint/freeze controls, transfer taxes, or heavy creator holdings?' at minimum cost (1 call, 30 CU). The normalizer resolves Solana `ownerAddress` and `freezeAuthority` against Birdeye's Security Data Glossary (present `null` or all-ones freeze sentinel = revoked; absent = `unknown`), converts explicit Token-2022 `transferFeeBasisPoints` to `%`, scales `creatorPercentage` and `top10HolderPercent` fractions (`0..1`) by `100` once, and surfaces provider-reported `isHoneypot` and `lpLocked` booleans. Any absent field stays `unknown` (`status: "unknown"`), which marks `meta.coverage = "partial"` (exit code `5`) rather than passing silently.

### Core capabilities

- Inspect 9 contract and ownership checks in a single 30 CU security request
- Distinguish revoked Solana authorities (explicit null or all-ones freeze sentinel) from absent unknown fields
- Convert explicit Token-2022 transfer-fee basis points to percentages while keeping opaque schedules unknown
- Convert creator and top-10 token-account fractions (0..1) to percentages once
- Label every check observed or unknown without inventing a composite safety score

## When to use and not for

### Use when

- "Is <SOLANA_MINT> still mintable or freezeable?"
- "Does <SOLANA_MINT> charge a Token-2022 transfer fee or block transfers?"
- "Run a fast 30-CU contract risk checklist on <SOLANA_MINT> before deeper research."
- "How much supply does the creator hold on <SOLANA_MINT>?"

### Disambiguation

If the user asks 'is this token safe to buy?', clarify: 'I can check its 9 on-chain contract flags in 30 CU (`skill-token-security`) or compute a full 5-pillar 0-100 risk score (`skill-token-dd-score`, 51 or 181 CU); which depth do you prefer?'

### Not for

- A 0-100 composite due-diligence score and letter grade: use `skill-token-dd-score`.
- Wallet-aggregated top-10/top-50 holder rankings and dev/sniper/bundler cohorts: use `skill-top-holder-analysis`.
- Combining contract security with price candlestick patterns: use `skill-contract-dd`.
- Tracking historical 4h USD liquidity changes: use `skill-rugcheck-audit` or `skill-lp-analysis`.

## Preflight

1. Verify local CLI credentials before any live call: `birdeye-cli config show --short` (`birdeyeConfigured: true`).
2. Preview the exact step plan and CU reservation offline at 0 CU: `birdeye-cli case skill-token-security --address <SOLANA_ADDRESS> --short --estimate-cu`.
3. Choose the narrowest mode that answers the question and pass `--max-cu <CU_BUDGET>` (ask the user first if `estimatedCu` exceeds their budget).

See [references/preflight.md](references/preflight.md) for credential setup and multi-command `workflow create` session caps.

## Inputs

| Parameter | Required | Default | Allowed values and notes |
| --- | :---: | --- | --- |
| `--address` | Yes | None | Solana token address |
| `--chain` | No | `solana` | solana |
| `--format` | No | `json` | json \| table \| interface \| plain \| ui |
| `--short` | No | `false` | Flag |
| `--estimate-cu` | No | `false` | Flag; preview without API calls |
| `--max-cu` | No | None | Nonnegative integer CU budget |

## Execution flow, modes, and cost

### Pipeline at a glance

| Step | Operation / endpoint | Input from | Extracts / computes | Feeds into | Mode | CU |
| --- | --- | --- | --- | --- | --- | ---: |
| 1 · `security` | `token.security` (`GET /defi/token_security`) | `--address` (Solana mint) | 9 normalized checks: mint authority, freeze authority, mutable metadata, non-transferable, transfer fee %, reported honeypot, reported LP lock, creator %, top-10 token accounts % | `Security observations` table (`checksObserved`, `checksUnknown`) | Default (single mode, fixed source) | 30 |

- **Total CU by mode**: 30 CU fixed before retries.
- **Stop rule**: Single-step fixed pipeline: stops after 1 `token.security` request (rejects `--step-overrides`).

### Modes and cost

| Mode | Max API calls | Planned CU | Evidence produced |
| --- | --- | --- | --- |
| Default (single-step checklist) | 1 | 30 CU | All 9 normalized Solana security and supply-share observations. |

### Mode by step matrix

| Step | Default (30 CU) | Consequence when skipped |
| --- | :---: | --- |
| 1 · `security` (`token.security`) | ✅ | Always runs; fixed single-call contract. |

### Cost and budget

Fixed 30 CU reservation. Ideal as a cheap 30-CU pre-screen inside a multi-command `--workflow` budget before running 181-CU `skill-token-dd-score` or 79/229-CU `skill-lp-analysis`.

## How to run

1. **Estimate cost (0 API calls, 0 CU)**:
   ```bash
   birdeye-cli case skill-token-security --address <SOLANA_ADDRESS> --short --estimate-cu
   ```
2. **Confirm budget if needed**: when `estimatedCu` exceeds the user's explicit cap or switches into multi-subject hydration, state the call count and planned CU and confirm before spending credits.
3. **Execute with an explicit CU cap**:
   ```bash
   birdeye-cli case skill-token-security --address <SOLANA_ADDRESS> --short --max-cu <CU_BUDGET>
   ```
4. **Inspect or audit without re-fetching (0 CU)**:
   Review full untruncated evidence from the local SQLite store via `birdeye-cli history` or check session spend via `birdeye-cli usage` instead of repeating paid API calls.

Use `birdeye-cli case skill-token-security --help` from any directory to inspect all flags.

## Conclusion logic

**Decision rules: Nine-Check Normalization and Unknown-Preservation**

Each of the 9 rows in `Security observations` resolves deterministically to an observed value or `null` (`status: "unknown"`):

1. **Mint / Freeze authority** (`securityControls`): explicit `mintable`/`isMintable` or `freezeable` boolean first; else on Solana, present `ownerAddress: null` / `freezeAuthority: null` (or `11111111111111111111111111111111` for freeze) $\Rightarrow \text{false}$ (inactive), valid 32-byte address $\Rightarrow \text{true}$ (active), absent/malformed $\Rightarrow \text{null}$.
2. **Transfer fee $\%$**:
   $$\text{fee}_{\,\%} = \begin{cases} 0 & \text{if } \texttt{transferFeeEnable} = \text{false} \\ \dfrac{\text{bps}}{100} & \text{if } 0 \le \text{bps} \le 10000 \\ \text{null} & \text{otherwise (opaque or missing schedule)} \end{cases}$$
   where $\text{bps} = \texttt{transferFeeData.transferFeeBasisPoints} \ ?? \ \texttt{transferFeeData.currentTransferFee.transferFeeBasisPoints}$.
3. **Supply shares**: $\text{Creator \%} = 100 \times \texttt{creatorPercentage}$ and $\text{Top-10 accounts \%} = 100 \times \texttt{top10HolderPercent}$ for fractions in $[0, 1]$.
4. **Boolean observations**: `mutableMetadata`, `nonTransferable`, `isHoneypot`, and `lpLocked ?? lockInfo.isLocked` accept strict booleans only; absent fields remain `null`.

Full step-by-step contracts, edge-case derivations, and official Birdeye endpoint documentation live in [references/details.md](references/details.md).

## Output and presentation

### What the answer must contain

Read the JSON envelope in this order: `meta.coverage` and `data.status` (`"complete-for-requested-scope"` on exit code `0`, or `"partial"` on exit code `5` when any check or step is incomplete), `data.missing`, `data.skillAnalysis.findings` (or `data.rows` on Price Surge / `data.metrics`), and `meta.cu`.

- Report `summary.checksObserved` and `summary.checksUnknown` out of 9 checks from `data.skillAnalysis.findings[0].summary`.
- List all **observed** checks with their value and interpretation `basis` from `tables[0].rows`.
- Group and disclose all **unknown** checks (`status: "unknown"`), stating clearly that unknown does not mean safe or `0%`.
- Note that `Top-10 token accounts · %` counts SPL token accounts rather than owner wallets, and report `meta.retrievedAt` + `meta.cu`.

### Display template

Use this fixed section order:
1. **Checklist summary**: token mint, `checksObserved / 9 observed`, `checksUnknown unknown`, and `meta.retrievedAt`.
2. **Security observations table**: `Check`, `Observed Value`, `Status` (`observed` / `unknown`), and `Basis`.
3. **Coverage & CU footer**: reminder that provider-reported honeypot/LP flags are not live sell simulations, `meta.coverage`, and `meta.cu` (30 CU).

### Worked example

Illustrative example command and condensed output (values below are documentation illustrations from `packages/birdeye-skills/content/skill-content.json`, not live market quotes):

```bash
birdeye-cli case skill-token-security --address pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn --short --max-cu 300
```

```text
PUMP (pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn) · 4 checks observed, 5 unknown
Mint authority active        no
Freeze authority active      no
Mutable metadata             unknown
Non-transferable             unknown
Transfer fee · %             unknown
Reported honeypot            unknown
Reported LP locked           unknown
Creator supply · %           0.0%
Top-10 token accounts · %    59.4%
```

**How to read this output**: On PUMP, 4 of 9 checks were observed: mint and freeze authorities are revoked (`no`), creator holds `0.0%`, and top-10 token accounts hold `59.4%`. The remaining 5 fields (including mutable metadata, transfer fee, honeypot, and LP lock) were not populated by the provider for this mint and must stay labeled `unknown`.

## Rules and what this result does not prove

### Presentation rules

Follow [references/presentation.md](references/presentation.md) alongside these skill-specific rules:

- Never translate `checksUnknown > 0` into '5 checks passed' or emit a manual pass/fail safety verdict.
- Do not relabel `Top-10 token accounts · %` as 'top 10 wallets'; use `skill-top-holder-analysis` for wallet-level concentration.

### What this result does not prove

- Inactive mint and freeze authorities do not prove a token can be sold or that liquidity cannot be pulled.
- `Reported honeypot: false` or `unknown` is an upstream metadata flag, not an on-chain swap simulation.
- `Creator supply: 0.0%` only checks the deployer address, not tokens transferred to related insider or bundler wallets.
- SPL token-account concentration can include AMM pool vaults or program escrow accounts alongside user accounts.

## Supported chains, limitations, and errors

Supported chains in this CLI: `solana`. Broader upstream Birdeye network coverage does not enable extra chains for this skill.

### Key limitations

- Fields the provider doesn't report show as unknown
- Honeypot and LP lock are provider-reported, not verified
- No overall safety score or verdict

### Execution notes

- Security payloads vary by token; absent fields remain unknown. No composite safety score or automatic trading verdict is produced.
- Provider-reported honeypot and LP-lock values are not independent simulation or lock verification. Transfer fees are interpreted only with explicit units.

Live requests require a Birdeye key with access to every requested endpoint; coverage may be incomplete. Plans fetch bounded pages, not complete populations. CU estimates exclude retries and are not confirmed billing. Skills perform research, not trading, continuous monitoring or copy-trade backtesting.

### Skill-specific errors

- Exit code `5` (`partial`): normal on Solana SPL tokens whenever optional Token-2022 or EVM-style fields (`isHoneypot`, `lpLocked`, `transferFeeData`) are `null` upstream; parse stdout JSON.
- `INVALID_INPUT` on `--step-overrides`: this skill locks its source contract; omit `--step-overrides`.

For exit codes (`0`, `2`, `3`, `4`, `5`), rate-limit handling, and ledger uncertainty reconciliation, read [references/errors.md](references/errors.md).

## Related skills and references

### Related skills

| Skill | When to switch |
| --- | --- |
| `skill-top-holder-analysis` | Measure true owner-wallet top-10 concentration and `dev`/`sniper`/`bundler` cohorts. |
| `skill-token-dd-score` | Combine security with holders, activity, liquidity OHLC, and smart money into a 0-100 score. |
| `skill-lp-analysis` | Check pool depth and historical liquidity stability. |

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
| 1 | `token.security` | `GET /defi/token_security` | 30 | Lite |

## Safety rules

- Before running, follow [references/preflight.md](references/preflight.md): CLI installed, key configured, plan covers the calls, estimate shown, budget approved.
- Never ask for, accept or store an API key, wallet private key or seed phrase in chat. The key stays in `BIRDEYE_API_KEY` or `birdeye-cli config init`.
- Read-only research: never place trades or present results as buy/sell advice.
- Do not spend CU above the approved `--max-cu`. If any payment would happen (for example x402 pay-per-request), state the price and get explicit confirmation first.
- Present results per [references/presentation.md](references/presentation.md); handle failures with [references/errors.md](references/errors.md); terms are in [references/glossary.md](references/glossary.md).
