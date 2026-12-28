---
name: skill-top-holder-analysis
description: "Break down a Solana token's top 10 to 50 holder wallets by supply share, compute top-1 and top-10 wallet concentration, and optionally inspect labeled holder cohorts such as dev, sniper, bundler and insider."
---

<!-- Generated from src/workflows/skill-top-holder-analysis/definition.ts, packages/birdeye-skills/content/skill-content.json, and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Top Holder Analysis

Queries Birdeye Holder Distribution (/holder/v1/distribution) in owner-wallet top-N mode (10 to 50 wallets) to measure top-1 and top-10 wallet supply concentration, and in full depth adds labeled cohort context (/token/v1/holder-profile).

- **Runtime requirement**: Requires the separately installed `birdeye-cli` (Node.js >=22.16) and configured Birdeye credentials.
- **Executable CLI recipe**: `birdeye-cli case skill-top-holder-analysis`
- **Supported chains**: `solana`

## Concept and core capabilities

Measure true owner-wallet concentration on a Solana token rather than SPL token-account concentration. A single whale or exchange can split balances across multiple SPL token accounts, and `token.security.top10HolderPercent` counts token accounts (often including pool vaults). This skill requests `/holder/v1/distribution` with `address_type=wallet, mode=top, offset=0` for `--top-n` (`10..50`, default `50`) at 30 CU (`core`), verifying 10 distinct valid top rows before emitting `top10SupplyPct`. Adding `--depth full` (+30 CU, 60 CU total) appends Birdeye's labeled cohort breakdown (`dev`, `sniper`, `bundler`, `insider`, `smart_trader`, `whales`, `kol`).

### Core capabilities

- Rank the top 10 to 50 holder wallets of a Solana token with exact token balances and supply percentages
- Compute top-1 and top-10 wallet supply concentration only when 10 distinct valid rows are present from offset 0
- Aggregate by owner wallet rather than SPL token accounts so split accounts are not miscounted
- Add Birdeye cohort counts and supply shares (dev, sniper, bundler, insider, smart_trader, whales, kol) in full depth

## When to use and not for

### Use when

- "Who are the top 10 holder wallets of <SOLANA_MINT>, and how much supply do they control?"
- "Show the top 50 holder wallets of <SOLANA_MINT> and check whether snipers or bundlers hold supply."
- "How concentrated is wallet ownership on <SOLANA_MINT>?"

### Disambiguation

If the user asks about 'holders' and specifically mentions smart-money PnL or dev/sniper cohorts, ask: 'Do you want overall largest holder wallets + cohort shares (`skill-top-holder-analysis`, `--depth full`) or individual `smart_trader` positions and activity (`skill-smart-money-holders`)?'

### Not for

- Listing individual `smart_trader` positions with average entry price, PnL, and timeline activity: use `skill-smart-money-holders`.
- Ranking active buyers/sellers by trading volume or realized PnL over 24h/7d: use `skill-top-trader-analysis`.
- Checking mint/freeze contract authorities: use `skill-token-security`.

## Preflight

1. Verify local CLI credentials before any live call: `birdeye-cli config show --short` (`birdeyeConfigured: true`).
2. Preview the exact step plan and CU reservation offline at 0 CU: `birdeye-cli case skill-top-holder-analysis --address <SOLANA_ADDRESS> --top-n 10 --short --estimate-cu`.
3. Choose the narrowest mode that answers the question and pass `--max-cu <CU_BUDGET>` (ask the user first if `estimatedCu` exceeds their budget).

See [references/preflight.md](references/preflight.md) for credential setup and multi-command `workflow create` session caps.

## Inputs

| Parameter | Required | Default | Allowed values and notes |
| --- | :---: | --- | --- |
| `--address` | Yes | None | Solana token address |
| `--top-n` | No | `50` | integer, >= 10, <= 50 |
| `--depth` | No | `core` | core \| full |
| `--chain` | No | `solana` | solana |
| `--format` | No | `json` | json \| table \| interface \| plain \| ui |
| `--short` | No | `false` | Flag |
| `--estimate-cu` | No | `false` | Flag; preview without API calls |
| `--max-cu` | No | None | Nonnegative integer CU budget |

## Execution flow, modes, and cost

### Pipeline at a glance

| Step | Operation / endpoint | Input from | Extracts / computes | Feeds into | Mode | CU |
| --- | --- | --- | --- | --- | --- | ---: |
| 1 · `distribution` | `token.holder-distribution` (`GET /holder/v1/distribution`) | `--address`, `--top-n` (`10..50`, default `50`) | Ranked owner wallets (`holding`, `supplyPct`), segment `percent_of_supply`, `top1SupplyPct`, `top10SupplyPct` | `summary` & `Holder wallets · fetched page` table | `core` & `full` | 30 |
| 2 · `profile` | `token.holder-profile` (`GET /token/v1/holder-profile`) | `--address` (`interval=1h`) | Labeled cohort `holder_count` and `percent_of_supply` (`dev`, `sniper`, `bundler`, `insider`, `smart_trader`, `whales`, `kol`) | `Holder cohorts · can overlap` table | `full` (`--depth full`) | 30 |

- **Total CU by mode**: Core: 30 CU (1 call). Full (`--depth full`): 60 CU (2 calls).
- **Stop rule**: `core` depth (default `--depth core`) stops after Step 1 (`distribution`). `full` depth runs both steps.

### Modes and cost

| Mode | Max API calls | Planned CU | Evidence produced |
| --- | --- | --- | --- |
| `core` (`--depth core`, default) | 1 | 30 CU | Top 10..50 owner wallets, exact token balances, top-1 %, top-10 %, and top-N segment share. |
| `full` (`--depth full`) | 2 | 60 CU | Adds Birdeye labeled cohort holder counts and supply percentages. |

### Mode by step matrix

| Step | `core` (30 CU, default) | `full` (60 CU) | Consequence when skipped |
| --- | :---: | :---: | --- |
| 1 · `distribution` (`token.holder-distribution`) | ✅ | ✅ | Always runs; supplies top-N wallet table and top-1/top-10 concentration. |
| 2 · `profile` (`token.holder-profile`) | - | ✅ | Labeled cohort breakdown (`dev`, `sniper`, `bundler`, `insider`, etc.) is omitted. |

### Cost and budget

Changing `--top-n` between `10` and `50` stays within one single 30 CU page on `/holder/v1/distribution`. Add `--depth full` (+30 CU) only when cohort labels (`dev`, `sniper`, `bundler`, `insider`) are relevant.

## How to run

1. **Estimate cost (0 API calls, 0 CU)**:
   ```bash
   birdeye-cli case skill-top-holder-analysis --address <SOLANA_ADDRESS> --top-n 10 --short --estimate-cu
   ```
2. **Confirm budget if needed**: when `estimatedCu` exceeds the user's explicit cap or switches into multi-subject hydration, state the call count and planned CU and confirm before spending credits.
3. **Execute with an explicit CU cap**:
   ```bash
   birdeye-cli case skill-top-holder-analysis --address <SOLANA_ADDRESS> --top-n 10 --short --max-cu <CU_BUDGET>
   ```
4. **Inspect or audit without re-fetching (0 CU)**:
   Review full untruncated evidence from the local SQLite store via `birdeye-cli history` or check session spend via `birdeye-cli usage` instead of repeating paid API calls.

Use `birdeye-cli case skill-top-holder-analysis --help` from any directory to inspect all flags.

## Conclusion logic

**Decision rules: Top-Wallet Concentration Validity and Non-Overlapping Cohorts**

### Concentration validation rule

Let returned rows be $(w_1, p_1), \dots, (w_m, p_m)$ where $p_i = \texttt{percent\_of\_supply}_i \in [0, 100]$ (already in percentage units; never multiply by 100). Define validity indicator:

$$\text{validTop} \iff (\texttt{mode} = \texttt{top}) \land (\texttt{address\_type} = \texttt{wallet}) \land (\texttt{offset} = 0) \land (|\{w_1, \dots, w_m\}| = m)$$

$$\text{top1SupplyPct} = \begin{cases} p_1 & \text{if } \text{validTop} \land m \ge 1 \\ \text{null} & \text{otherwise} \end{cases}, \qquad \text{top10SupplyPct} = \begin{cases} \sum_{i=1}^{10} p_i & \text{if } \text{validTop} \land m \ge 10 \land \sum_{i=1}^{10} p_i \le 100 \\ \text{null} & \text{otherwise} \end{cases}$$

Note that `summary.segmentSupplyPct` covers the entire requested `top_n` segment (for example top 50 wallets when `--top-n 50`), which is distinct from `top10SupplyPct`.

Full step-by-step contracts, edge-case derivations, and official Birdeye endpoint documentation live in [references/details.md](references/details.md).

## Output and presentation

### What the answer must contain

Read the JSON envelope in this order: `meta.coverage` and `data.status` (`"complete-for-requested-scope"` on exit code `0`, or `"partial"` on exit code `5` when any check or step is incomplete), `data.missing`, `data.skillAnalysis.findings` (or `data.rows` on Price Surge / `data.metrics`), and `meta.cu`.

- Report `basis` (`wallet`), `observedWallets`, `top1SupplyPct`, `top10SupplyPct`, and `segmentSupplyPct` (labeling which `--top-n` segment it covers) from `findings[0].summary`.
- Show the top ranked holder wallets (`rank`, `wallet`, `holding`, `supplyPct`) from `tables[0]`.
- When `--depth full` ran, present `Holder cohorts · can overlap` (`tables[1]`) and remind the user that tags overlap and cannot be summed.
- Report `pagination` (`hasMore`), `missing`, `meta.retrievedAt`, and `meta.cu`.

### Display template

Use this fixed section order:
1. **Concentration headline**: mint address, `wallet` basis, `top1SupplyPct`, `top10SupplyPct`, and `top-N segmentSupplyPct` (`observedWallets` rows).
2. **Top holder wallets table**: `Rank`, `Wallet`, `Holding (Tokens)`, `Supply Share %`.
3. **Labeled holder cohorts** *(omit when `--depth core`)*: `Cohort`, `Holders`, `Supply %` (with non-additivity note).
4. **Coverage and CU footer**: `pagination`, `missing`, `meta.retrievedAt`, and `meta.cu`.

### Worked example

Illustrative example command and condensed output (values below are documentation illustrations from `packages/birdeye-skills/content/skill-content.json`, not live market quotes):

```bash
birdeye-cli case skill-top-holder-analysis --address pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn --top-n 10 --short --max-cu 300
```

```text
PUMP (pumpCmXqMfrsAkQ5r49WcJnRayYRqmXz6ae8H7H9Dfn) · top 1 holds 27.8%, top 10 hold 59.4%
1  Cfq1ts1iFr1eUWWBm8eFxUzm5R3YA3UvMZznwiShbgZt  27.81%
2  8UhbNoBXmGoxJr2TeWW8wmSMoWmjS2rTT2tVJxzuTogC  9.71%
3  9pkFKCR1mdS31JxjKdtmWg2awZUg6vJUYVY722DAcXzv  4.25%
4  BBvQteuawKB2UtExfevL8HYLjWWsgmWXsp922vFbvCfT  3.03%
Cohorts: bundler 5,985 · sniper 3 · insider 0 · dev 0
```

**How to read this output**: The single largest wallet holds 27.81% of PUMP and the top 10 wallets control 59.4% overall, while full-depth cohort labels flag 5,985 bundlers and 3 snipers (`dev: 0`, `insider: 0`). Remember that the largest wallet on a Solana token is frequently an AMM pool authority, vesting vault, or exchange hot wallet rather than an individual whale.

## Rules and what this result does not prove

### Presentation rules

Follow [references/presentation.md](references/presentation.md) alongside these skill-specific rules:

- Never label `segmentSupplyPct` (e.g. top-50 share) as `top10SupplyPct`.
- Never infer coordinated Sybil ownership from cohort labels alone, and never sum cohort percentages.

### What this result does not prove

- A single wallet holding 25%+ of supply does not automatically mean an individual whale; AMM liquidity vaults, bonding curves, and lock/vesting programs appear as top holders unless excluded.
- Low `top10SupplyPct` does not rule out insider concentration split across hundreds of fresh or bundled wallets.
- Snapshot balances do not show whether top holders are accumulating or dumping (use `skill-smart-money-holders --depth full`, `skill-kol-signal`, or `skill-top-trader-analysis`).
- Shared Birdeye tags (`bundler`, `sniper`) do not prove two wallets belong to the same entity.

## Supported chains, limitations, and errors

Supported chains in this CLI: `solana`. Broader upstream Birdeye network coverage does not enable extra chains for this skill.

### Key limitations

- Top 10-50 wallets per run
- Supply share is by wallet, not token account

### Execution notes

- One distribution page of 10–50 wallets. Top-10 is unavailable when fewer than ten valid, distinct rows are returned.
- Supply percentages use the distribution provider's denominator; token-account concentration from security is not relabeled as wallet concentration.

Live requests require a Birdeye key with access to every requested endpoint; coverage may be incomplete. Plans fetch bounded pages, not complete populations. CU estimates exclude retries and are not confirmed billing. Skills perform research, not trading, continuous monitoring or copy-trade backtesting.

### Skill-specific errors

- Partial result (`top-10 wallet concentration unavailable`): token has `< 10` total holders or returned duplicate/incomplete rows.
- `INVALID_INPUT` on `--top-n`: `--top-n` must be an integer between `10` and `50`.

For exit codes (`0`, `2`, `3`, `4`, `5`), rate-limit handling, and ledger uncertainty reconciliation, read [references/errors.md](references/errors.md).

## Related skills and references

### Related skills

| Skill | When to switch |
| --- | --- |
| `skill-smart-money-holders` | Inspect exact wallet positions, PnL, and dated buy/sell timelines for `smart_trader` holders. |
| `skill-wallet-analysis` | Deep-dive one large whale wallet discovered in the top-holders list. |
| `skill-lp-analysis` | Cross-check pool addresses so AMM liquidity pools are distinguished from individual holders. |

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
| 1 | `token.holder-distribution` | `GET /holder/v1/distribution` | 30 | Lite |

## Safety rules

- Before running, follow [references/preflight.md](references/preflight.md): CLI installed, key configured, plan covers the calls, estimate shown, budget approved.
- Never ask for, accept or store an API key, wallet private key or seed phrase in chat. The key stays in `BIRDEYE_API_KEY` or `birdeye-cli config init`.
- Read-only research: never place trades or present results as buy/sell advice.
- Do not spend CU above the approved `--max-cu`. If any payment would happen (for example x402 pay-per-request), state the price and get explicit confirmation first.
- Present results per [references/presentation.md](references/presentation.md); handle failures with [references/errors.md](references/errors.md); terms are in [references/glossary.md](references/glossary.md).
