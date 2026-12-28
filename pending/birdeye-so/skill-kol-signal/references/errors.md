# Shared Errors, Exit Codes, and Recovery

Reference for CLI exit codes, application error envelopes, and upstream Birdeye HTTP errors ([Birdeye Error Handling](https://data.birdeye.so/docs/guides/error-handling)).

## 1. CLI exit codes

| Exit code | Meaning | Agent action |
| --- | --- | --- |
| `0` | Complete result for requested scope, valid `--estimate-cu` preview, local `--rescore`, or `--help` / `--version`. | Parse stdout JSON and report findings. |
| `1` | Runtime, network, upstream HTTP `5xx`/`429` exhaustion, or local SQLite storage failure. | Read stderr JSON `error.code` and `meta.cu`; do not blind-retry non-retryable errors. |
| `2` | `INVALID_INPUT`: flag, address, chain, window, or parameter combination failed local validation before any paid call. | Fix the offending flag or ask the user to clarify the input; 0 CU was spent. |
| `3` | `AUTH_MISSING` or `AUTH_INVALID`: missing local key or rejected `X-API-KEY` (`HTTP 401`). | Stop live calls; ask the user to verify or re-enter their key via `birdeye-cli config init` (or fix an empty/stale exported `BIRDEYE_API_KEY`). |
| `4` | `CU_BUDGET_EXCEEDED`: planned step or retry would exceed `--max-cu` or `--workflow` budget. | Report any partial evidence already saved, show `estimatedCu`, and ask the user before raising `--max-cu`. |
| `5` | `partial` workflow result: one or more steps failed, hit budget, or lacked upstream fields, while valid JSON was still emitted on stdout. | **Parse stdout JSON.** Report available findings, list `data.missing`, and do not auto-rerun the whole skill. |

## 2. Application and upstream error codes

Errors on stderr use `{ "error": { "code", "message", "retryable", "details?" }, "meta"?: { "runId", "cu" } }`. Partial runs record step-level failures inside `data.missing[]` while exiting `5`.

| Error code / symptom | Upstream / trigger | Stops remaining steps? | Recovery |
| --- | --- | --- | --- |
| `birdeye-cli: command not found` | CLI not installed or npm's global `bin` directory not on `PATH`. | Before execution (0 CU) | Follow [preflight.md](preflight.md) step 1 and ensure `$(npm prefix -g)/bin` is on `PATH`. |
| `INVALID_INPUT` | Malformed Solana/EVM address, inverted min/max band, `--from` without `--to`, unsupported duration, or >5,000 OHLCV intervals. | Fails preflight (0 CU) | Correct the CLI flags (`birdeye-cli case <skill> --help`) and re-run `--estimate-cu`. |
| `UNSUPPORTED_CHAIN` | Chain outside the skill's `supportedChains` (for example, EVM chain on a Solana-only skill, or `arbitrum` on Price Surge). | Fails preflight (0 CU) | Check `birdeye-cli cases --short` or switch to a supported chain. |
| `AUTH_MISSING` | Neither `BIRDEYE_API_KEY` nor `config.sqlite` has a key on a live call. | Yes (hard stop) | Run `birdeye-cli config init` locally. |
| `AUTH_INVALID` | Birdeye returned `HTTP 401 Unauthorized` (or an empty/stale `BIRDEYE_API_KEY` overrode the saved key). | Yes (hard stop) | Run `birdeye-cli doctor --short`, `unset BIRDEYE_API_KEY` if stale, or update local credentials. |
| `ACCESS_DENIED` | Birdeye returned `HTTP 403 Forbidden` (plan tier lacks access to this endpoint). | Yes (hard stop) | Report which endpoint was denied (`data.missing`); suggest a mode or skill that avoids that endpoint, or upgrade the Birdeye BDS package. |
| `CU_BUDGET_EXCEEDED` | Next request reservation would exceed `--max-cu`, `--workflow`, or `--session-max-cu`. | Yes (hard stop) | Keep completed steps from stdout/history; reduce scope (`--limit`, `--top`, `--dd-mode standard`, `--skip-*`) or ask user for a higher budget. |
| `REQUEST_LIMIT` | Run hit the maximum attempt bound (`max(20, plan.maxRequests * 2)`). | Yes (hard stop) | Inspect saved partial evidence in `history show <runId>`. |
| `RATE_LIMIT` | Birdeye returned `HTTP 429 Too Many Requests` after retry (`Retry-After` respected once by default; wallet endpoints allow 5 req/s and 75 req/min). | Step fails; non-critical siblings continue | Wait for rate-limit window before retrying and run skills one at a time; note that each retry reserves CU. |
| `UPSTREAM_ERROR` | Birdeye returned `HTTP 400`, `422`, or `5xx`, or an invalid payload shape. | Step fails (`token.overview` / `token.security` blocks dependent steps for that token) | Report partial evidence and cite the failed `step` and `operation` from `data.missing`. |
| `RESPONSE_TOO_LARGE` | Upstream payload exceeded 20 MB. | Step fails | Narrow `--scan-limit`, `--limit`, or time window. |
| Monthly CU allowance reached | Account monthly credits exhausted. | Calls fail | Check `birdeye-cli usage credits` (1 CU) to inspect cycle usage and remaining CU; see [cost and credits](https://github.com/birdeye-so/birdeye-data-ai/blob/main/docs/cost-and-credits.md). |
| `success: true` with empty data | Address not indexed on that chain or too new. | Empty source | Confirm the chain and address; report "no data", never "safe". |

## 3. Ledger CU states on failure

`meta.cu` tracks three attempt states in `usage.sqlite`:
- `completed`: response received and parsed; local catalog CU is counted in estimated total.
- `uncertain`: request timed out, disconnected, or returned an upstream error after dispatch; provider may or may not have billed CU. Never claim an uncertain attempt was free.
- `not-sent`: aborted before dispatch; 0 CU used.
