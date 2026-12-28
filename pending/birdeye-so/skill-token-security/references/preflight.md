# Shared Preflight Procedure

Run these checks before making any live Birdeye API call.

## 1. Verify CLI and local credentials (0 CU)

Confirm `birdeye-cli` (Node.js >=22.16) is installed. If missing, install it from source:

```bash
git clone https://github.com/birdeye-so/birdeye-data-ai && cd birdeye-data-ai/packages/birdeye-cli && npm ci && npm i -g "./$(npm pack --silent | tail -1)"
```

Check whether a Birdeye API key is configured locally:

```bash
birdeye-cli config show --short
# Or inspect full runtime and SQLite paths:
birdeye-cli doctor --short
```

- Check `birdeyeConfigured: true` in the JSON output (or verify `BIRDEYE_API_KEY` is set in the shell environment).
- If `birdeyeConfigured` is `false` and `BIRDEYE_API_KEY` is unset, instruct the user to run `birdeye-cli config init` in their own terminal and enter the key at the hidden prompt (or export `BIRDEYE_API_KEY` in their own shell). Never ask the user to paste an API key into chat or write a key into a file.
- Do not run `birdeye-cli doctor --live` during preflight unless the user asks for a paid connectivity check (it spends 1 CU on `/defi/networks`).
- Validate inputs and plan tier: confirm the address format matches the chain (Solana Base58 32-44 chars or EVM `0x` + 40 hex), confirm the chain is supported by the skill, and confirm the user's Birdeye plan covers the skill's *Lowest plan* (otherwise calls return `403`).

## 2. Preview the execution plan and CU reservation (0 CU)

Every skill supports `--estimate-cu`. Run the command with the user's exact inputs and `--estimate-cu` first:

```bash
birdeye-cli case <skill-id> [skill-flags] --estimate-cu --short
# For Price Surge:
birdeye-cli price-surge [surge-flags] --estimate-cu --short
```

Inspect the returned JSON plan:
- `estimatedCu`: upper-bound local CU reservation before retries.
- `maxRequests`: total planned upstream requests, including bounded fan-out steps.
- `steps[]`: ordered operations, normalized parameters, per-call `cost`, and `subjects` fan-out count.
- `notes[]`: provisional pricing warnings (such as OHLCV, liquidity history, or liquidity OHLC) and unevaluated cap notices.

`--estimate-cu` makes zero network calls, requires no API key, and writes no run history.

## 3. Select mode and enforce a CU budget

1. **Match mode to the question**: start with the lightest mode (`standard`, `core`, or `fast`, or `--skip-*` flags on wallet/contract skills) when the user asks a narrow question. Choose `advanced`, `full`, or `deep` only when the question needs the extra evidence steps.
2. **Gate on budget**:
   - If the user stated a CU budget and `estimatedCu` exceeds it, stop and ask whether to switch to a lighter mode, lower `--limit` / `--top`, or raise `--max-cu`.
   - When no explicit budget was given, show the estimated CU and pass `--max-cu <BUDGET>` set to at least `estimatedCu` (or add headroom for one retry on critical steps) so retries cannot spend unbounded CU.
3. **Group multi-command sessions (optional)**: when chaining several skills in one investigation, create a shared ledger budget first:

```bash
birdeye-cli workflow create --label research --max-cu 500 --short
birdeye-cli case <skill-id> [flags] --workflow <WORKFLOW_ID> --max-cu 200 --short
birdeye-cli usage show --workflow <WORKFLOW_ID> --short
```

4. **Reuse saved runs at 0 CU**: before re-fetching the same subject, check `birdeye-cli history list --limit 10 --short` and read `birdeye-cli history show <RUN_ID>`. For `skill-token-dd-score`, use `--rescore <RUN_ID>` to recalculate with different `--dd-mode`, `--top-n`, or `--liq-candles` at 0 CU.

Never ask for, accept, or store a wallet private key or seed phrase. Skills perform read-only research and never execute trades. If anything would trigger a payment (for example an x402 pay-per-request client), state the price and get explicit confirmation first.
