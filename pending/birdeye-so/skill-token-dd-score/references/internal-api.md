<!-- Generated from docs/internal-api.md; edit the source and run npm run skills:sync. -->

# Standalone research API

`birdeye-api` serves `POST /price-surge` and `POST /token-dd` in a separate process from the `birdeye-cli` web interface. Each request uses the caller's Birdeye API key to collect upstream data, run the deterministic research logic, and return raw evidence, computed metrics, missing checks, and CU accounting. An AI provider is not required.

## Install and run

Requires Node.js >=22.16. From `packages/birdeye-cli/` in a source checkout:

```bash
npm ci
npm run build
npm run api:start -- --port 8788 --max-cu 320
```

For live data, the client sends its own Birdeye key in `X-API-KEY` on every request. The service forwards that key to all upstream calls and retries within that request. Birdeye validates the key and charges the caller's account. No server Birdeye key or separate internal API token is required, and the service never falls back to `BIRDEYE_API_KEY` in its own environment or credentials saved in CLI configuration. Offline estimates work without a key.

Keep the key in the client's local environment or secret store, outside agent conversations. Send keys only in request headers, never in JSON bodies or query parameters. Each live request creates a fresh runner for its key; the key is never printed or stored in run inputs, reports, or configuration. CU accounting records a credential fingerprint rather than the raw key.

The built entrypoint is `node dist/internal-api/index.js`. During development, `npm run api:dev -- --port 8788` builds and starts it. To install the binaries globally:

```bash
npm pack
npm install --global ./birdeye-cli-0.4.0.tgz
birdeye-api --help
birdeye-api --port 8788 --max-cu 320
```

Use the tarball filename printed by `npm pack`; npm registry distribution is not configured yet. The package installs `birdeye-cli`, `birdeye-api`, and `token-dd-score`.

The listener defaults to `127.0.0.1:8788`. `--host` and `--port` change the bind address (`--port 0` picks a free port). `GET /health` is an unauthenticated liveness check and does not test upstream credentials or subscription entitlements. Place a TLS reverse proxy in front of remote deployments so the caller's key stays encrypted in transit. Browser `Origin` headers and CORS are rejected; this API serves server-to-server clients sending `X-API-KEY`.

`--config-dir <path>` selects the SQLite CU and history directory (defaulting to `BIRDEYE_CONFIG_DIR` or `~/.config/birdeye`). The default shares run history with `birdeye-cli`; pass a separate directory for isolated storage. The API does not read saved credentials from that directory. Rotating a caller's key takes effect on their next request without restarting the server. `Ctrl+C` or `SIGTERM` aborts active requests, saves collected evidence, and closes the process.

## Call the endpoints

Run these examples from a client terminal with `BIRDEYE_API_KEY` exported locally. Put research inputs in the JSON body and credentials in `X-API-KEY`. Unknown fields and unsupported chains fail validation before any upstream request is sent. For a free estimate (`"estimate_cu": true`), you can omit `X-API-KEY`.

```bash
# Free estimate; remove "estimate_cu":true to fetch live data and spend CU.
curl http://127.0.0.1:8788/price-surge \
  -H "X-API-KEY: $BIRDEYE_API_KEY" \
  -H 'Content-Type: application/json' \
  --data '{"chain":"solana","mode":"advanced","with_security":true,"top":3,"min_market_cap":50000,"max_market_cap":5000000,"estimate_cu":true,"max_cu":320}'

curl http://127.0.0.1:8788/token-dd \
  -H "X-API-KEY: $BIRDEYE_API_KEY" \
  -H 'Content-Type: application/json' \
  --data '{"chain":"solana","address":"So11111111111111111111111111111111111111112","mode":"standard","estimate_cu":true,"max_cu":51}'
```

Shared controls:
- `estimate_cu` (boolean, default `false`): returns the execution plan and CU reservation without upstream calls or a saved run.
- `max_cu` (nonnegative integer or `null`): caps local CU reservations for the request. A server `--max-cu` ceiling always applies; callers can lower it, never raise or clear it. Retries reserve additional CU. Estimates reflect local catalog reservations, not confirmed provider billing.

### Price Surge (`POST /price-surge`)

`POST /price-surge` accepts the snake_case inputs of `skill-price-surge`, including `chain`, `interval`, `mode`, market-cap and liquidity bands, `top`, `with_security`, and risk thresholds. Standard fetches one Token List V3 page (50 estimated CU). Advanced hydrates at most `min(top, limit)` first-pass survivors. On Solana with security and holder health enabled, estimated cost before retries is up to `50 + 90 * min(top, limit)` CU.

Supported chains: `solana`, `bsc`, `base`, `ethereum`, `robinhood`. Arbitrum is rejected because Birdeye's Token List V3 contract does not list it. Holder-health enrichment runs on Solana only. Trader enrichment fetches one page of 10 wallets (`1m` and `5m` screens fall back to the `30m` trader window). Missing tags or security fields stay `null`, and excluded rows are not backfilled.

### Token Due-Diligence Score (`POST /token-dd`)

`POST /token-dd` accepts:

| Field | Default | Allowed values |
| --- | --- | --- |
| `address` | required | Solana token mint address |
| `chain` | `solana` | `solana` only |
| `mode` | `advanced` | `standard` \| `advanced` |
| `top_n` | `50` | Integer `10..50` (advanced holder-distribution page size) |
| `liq_resolution` | `15m` | `1m`, `5m`, `15m`, `30m`, `1h`, `4h`, `1D` |
| `liq_candles` | `96` | Integer `1..100` (advanced liquidity OHLC sample count) |

Standard fetches token overview (`includes=money_flow`) and token security (2 calls, 51 estimated CU). Advanced adds holder distribution, holder profile, up to 100 top holders, tagged money flow, and liquidity OHLC (7 calls, provisional 181 CU). Liquidity OHLC reserves a provisional 30 CU rather than a verified dynamic upper bound. Advanced-only flags are validated in standard mode without adding calls.

Missing checks reduce pillar coverage instead of counting as passed checks. Standard and advanced scores are not comparable. Only the default reconstructed scoring preset is implemented. To re-score saved evidence at 0 CU, use `birdeye-cli case skill-token-dd-score --rescore <run-id>` or `token-dd-score --rescore <run-id>`.

## Responses and HTTP status codes

Live requests wait for completion and return `{schemaVersion: 1, data: {...}, meta: {...}}`.
- Price Surge sets `data.kind = "price-surge-v1"` with kept `rows`, `dropped` exclusions, `sources`, and `raw_response`.
- Token Due-Diligence Score sets `data.kind = "skill-token-dd-score"` with scored output in `data.skillAnalysis.findings[0]` and raw payloads in `data.sources`.

HTTP `200` can carry `meta.coverage = "partial"` after an upstream error, budget stop, or missing check. Always inspect `meta.coverage` and `data.missing` before interpreting results. Fatal execution errors return `{error, run_id, result?}` with the latest checkpoint if available. Disconnecting aborts remaining steps, though requests already in flight can still spend CU. Runs are saved to `usage.sqlite` and readable via `birdeye-cli history`.

| Status | Meaning |
| --- | --- |
| `400` | Invalid JSON, parameter values, chain, or query string |
| `401` | Live request missing `X-API-KEY` or header is malformed |
| `403` | Browser `Origin` header rejected |
| `404` / `405` | Unknown route or unsupported HTTP method |
| `409` | Another live run is already active in this API process |
| `413` / `415` | Request body exceeds 64 KiB or `Content-Type` is not `application/json` |
| `500` / `502` | Storage/internal failure or fatal upstream execution failure |
| `503` | Service shutting down or request cancelled |

One live run executes at a time per `birdeye-api` process; free estimates remain available while a live run is active. There is no request queue, cross-process budget, automatic pagination, or background polling.

## Code boundaries

- `src/internal-api/index.ts`: CLI flags, storage path, startup, and graceful shutdown.
- `src/internal-api/server.ts`: HTTP routing, `X-API-KEY` header extraction, and client disconnect propagation.
- `src/internal-api/service.ts`: input validation, single-flight execution lock, CU ceiling enforcement, and SQLite persistence via a per-request `Runner`.

Terminal users and installed agent skills invoke `birdeye-cli` in-process and do not need `birdeye-api` running. The local web console (`birdeye-cli --format interface` on port 8787) and the public catalog server (`apps/skills-api`) are separate processes and do not serve `/price-surge` or `/token-dd`.
