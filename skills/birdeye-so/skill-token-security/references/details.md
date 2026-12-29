<!-- Generated from src/workflows/skill-token-security/definition.ts and scripts/lib/skill-specs.mjs; run npm run skills:sync. -->

# Token Security Check: API, Mathematical, and Field Reference

Companion reference for [../SKILL.md](../SKILL.md) (`skill-token-security`).

## Official Birdeye API endpoints and CU pricing

All endpoint paths, parameters, and Compute Unit (CU) models below are verified against official Birdeye Data Services documentation:
- [What is Compute Unit Cost](https://data.birdeye.so/docs/guides/what-is-compute-unit-cost)
- [Dynamic Compute Unit Cost](https://data.birdeye.so/docs/guides/compute-unit-cost/dynamic-compute-unit-cost)
- [Error Handling](https://data.birdeye.so/docs/guides/error-handling)

| CLI operation | HTTP endpoint | Official Birdeye documentation | CLI reservation | Upstream Birdeye CU rule |
| --- | --- | --- | --- | --- |
| `token.security` | `GET /defi/token_security` | [Token - Security](https://data.birdeye.so/docs/data-api/security/get-defi-token-security) | 30 CU fixed | Fixed: 30 CU on live BDS endpoint docs (25 CU in earlier CU summary table) |

## Step-by-step specification

### 1 · `security`

- **CLI operation & wire endpoint**: `token.security` (`GET /defi/token_security`)
- **Official Birdeye reference**: [Token - Security](https://data.birdeye.so/docs/data-api/security/get-defi-token-security)
- **Active mode & max calls**: Default; max calls per run: 1
- **CU reservation**: 30 CU fixed *(upstream: Fixed: 30 CU on live BDS endpoint docs (25 CU in earlier CU summary table))*
- **Request parameters**: `address` (Solana mint). Fixed source: `--step-overrides` is rejected.
- **Extracted fields & units**: Produces `summary.{checksObserved, checksUnknown}` (summing to 9) and the 9-row `Security observations` table.
- **Missing or failure behavior**: Any check with `value === null` appends `<Check> unavailable` to `findings[0].missing`, setting `meta.coverage = "partial"` (exit `5`) when <9 fields are populated upstream.

## Complete derivations and rules

**Decision rules: Nine-Check Normalization and Unknown-Preservation**

Each of the 9 rows in `Security observations` resolves deterministically to an observed value or `null` (`status: "unknown"`):

1. **Mint / Freeze authority** (`securityControls`): explicit `mintable`/`isMintable` or `freezeable` boolean first; else on Solana, present `ownerAddress: null` / `freezeAuthority: null` (or `11111111111111111111111111111111` for freeze) $\Rightarrow \text{false}$ (inactive), valid 32-byte address $\Rightarrow \text{true}$ (active), absent/malformed $\Rightarrow \text{null}$.
2. **Transfer fee $\%$**:
   $$\text{fee}_{\,\%} = \begin{cases} 0 & \text{if } \texttt{transferFeeEnable} = \text{false} \\ \dfrac{\text{bps}}{100} & \text{if } 0 \le \text{bps} \le 10000 \\ \text{null} & \text{otherwise (opaque or missing schedule)} \end{cases}$$
   where $\text{bps} = \texttt{transferFeeData.transferFeeBasisPoints} \ ?? \ \texttt{transferFeeData.currentTransferFee.transferFeeBasisPoints}$.
3. **Supply shares**: $\text{Creator \%} = 100 \times \texttt{creatorPercentage}$ and $\text{Top-10 accounts \%} = 100 \times \texttt{top10HolderPercent}$ for fractions in $[0, 1]$.
4. **Boolean observations**: `mutableMetadata`, `nonTransferable`, `isHoneypot`, and `lpLocked ?? lockInfo.isLocked` accept strict booleans only; absent fields remain `null`.

## Extended notes and edge cases

### Complete 9-check mapping table

| # | Check label | Upstream field(s) | Conversion / rule |
| ---: | --- | --- | --- |
| 1 | `Mint authority active` | `mintable`, `isMintable`, `ownerAddress` | Explicit bool; else Solana `null -> false`, valid pubkey `-> true`, absent `-> null` |
| 2 | `Freeze authority active` | `freezeable`, `freezeAuthority` | Explicit bool; else Solana `null` or `111...111 -> false`, valid pubkey `-> true`, absent `-> null` |
| 3 | `Mutable metadata` | `mutableMetadata` | Strict boolean or `null` |
| 4 | `Non-transferable` | `nonTransferable` | Strict boolean or `null` |
| 5 | `Transfer fee · %` | `transferFeeEnable`, `transferFeeData` | `false -> 0%`; `0 <= bps <= 10000 -> bps / 100`; else `null` |
| 6 | `Reported honeypot` | `isHoneypot` | Provider flag only (no swap simulation); strict boolean or `null` |
| 7 | `Reported LP locked` | `lpLocked`, `lockInfo.isLocked` | Provider flag only; strict boolean or `null` |
| 8 | `Creator supply · %` | `creatorPercentage` | Fraction $x \in [0, 1] \mapsto 100x$; else `null` |
| 9 | `Top-10 token accounts · %` | `top10HolderPercent` | Fraction $x \in [0, 1] \mapsto 100x$ (**token accounts**, not unique owner wallets) |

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
| `data.skillAnalysis.findings[0].summary` | `object` | `{ checksObserved: 0..9, checksUnknown: 0..9 }`. |
| `data.skillAnalysis.findings[0].tables[0].rows[]` | `array` | Nine rows of `{ check, value, status ("observed" \| "unknown"), basis, sourceId, retrievedAt }`. |
| `data.skillAnalysis.findings[0].missing` | `string[]` | Names of checks whose upstream values were `null`. |

## Companion files in this package

- [../SKILL.md](../SKILL.md): quick operational guide, mode matrix, and display template.
- [preflight.md](preflight.md): credential check, `--estimate-cu`, and `--max-cu` session budgeting.
- [presentation.md](presentation.md): unit, `null`-preservation, and window-isolation rules.
- [errors.md](errors.md): CLI exit codes, application error codes, and upstream HTTP statuses.
- [glossary.md](glossary.md): Birdeye Data terms, plan tiers, and metric definitions.
