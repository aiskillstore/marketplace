---
name: token-duediligence
description: Compatibility alias of skill-token-dd-score (prefer that skill for new installs). Calculate or explain Birdeye Token Due-Diligence Score for a Solana token, including advanced liquidity and holder evidence, or re-score a saved run locally at zero CU.
---

# Token Due-Diligence Score (Compatibility Package)

Compatibility entrypoint for `skill-token-dd-score`: computes the 0-100 five-pillar Solana Token Due-Diligence Score across Standard (2 calls, 51 CU) and Advanced (7 calls, provisional 181 CU) modes, or re-scores saved SQLite evidence locally at 0 CU.

- **Runtime requirement**: Requires the separately installed `birdeye-cli` (Node.js >=22.16) and configured Birdeye credentials (`BIRDEYE_API_KEY` or `birdeye-cli config init`).
- **Preferred current skill**: Install and invoke `skill-token-dd-score` (`birdeye-cli case skill-token-dd-score` or `token-dd-score`).
- **Supported chains**: `solana`

## Preflight

1. Check credentials: `birdeye-cli config show --short`
2. Estimate cost at 0 CU: `birdeye-cli case skill-token-dd-score --address <SOLANA_MINT> --dd-mode advanced --short --estimate-cu`
3. Enforce a budget cap with `--max-cu <CU_BUDGET>` (see [references/preflight.md](references/preflight.md)).

## Modes, cost, and execution

| Mode | API calls | Planned CU | Evidence scope |
| --- | ---: | --- | --- |
| `standard` (`--dd-mode standard`) | 2 | 51 CU | `token.overview` (`includes=money_flow`, 21 CU) + `token.security` (30 CU) |
| `advanced` (`--dd-mode advanced`, default) | 7 | 181 CU (provisional) | Adds `token.holder-distribution` (30 CU), `token.holder-profile` (30 CU), `token.holders` (30 CU), `token.money-flow` (10 CU), and `token.liquidity-ohlc` (30 CU provisional) |
| Local replay (`--rescore <RUN_ID_OR_PATH>`) | 0 | 0 CU | Re-evaluates `--dd-mode`, `--top-n`, or `--liq-candles` against stored evidence without network calls |

```bash
# Live Advanced score
birdeye-cli case skill-token-dd-score --address <SOLANA_MINT> --dd-mode advanced --short --max-cu 200

# Zero-CU local re-score from saved run ID or full JSON export
token-dd-score --rescore <RUN_ID_OR_FULL_JSON_PATH> --mode advanced --top-n 25
```

## Core scoring formula

For pillar weights $(w_{\text{sec}}, w_{\text{hold}}, w_{\text{act}}, w_{\text{liq}}, w_{\text{sm}}) = (0.17, 0.28, 0.20, 0.25, 0.10)$ and active pillar set $\mathcal{P} = \{p : S_p \neq \text{null}\}$:

$$S_{\text{base}} = \frac{\sum_{p \in \mathcal{P}} w_p S_p}{\sum_{p \in \mathcal{P}} w_p}, \qquad S_{\text{final}} = \operatorname{round}_2\!\bigl(\operatorname{clamp}(S_{\text{base}} \cdot G,\, 0,\, 100)\bigr)$$

where $G \in [0.85, 1.00]$ is the 15m liquidity OHLC drawdown gate ($G = 1.00$ when liquidity OHLC is absent or has $< 2$ candles). Standard and Advanced scores cover different denominators and must not be compared directly.

## Rules, limitations, and references

- Preserve `null` / `N/A` signals as excluded from pillar denominators rather than zero-filled; follow [references/presentation.md](references/presentation.md).
- Standard and Advanced scores are not comparable; holder and liquidity pages are bounded samples; liquidity OHLC 30 CU reservation is provisional; only the default reconstructed preset (`token-dd-reconstructed-v1`) is implemented.
- Read [references/scoring.md](references/scoring.md) for complete Hermite smoothstep equations, all 5 pillar tables, official Birdeye endpoint links, and output JSON paths.
- Read [references/errors.md](references/errors.md) for CLI exit codes (`0`, `2`, `3`, `4`, `5`), [references/glossary.md](references/glossary.md) for terms, and [references/internal-api.md](references/internal-api.md) for `POST /token-dd` on `birdeye-api`.
