---
name: jarbird-cost-guard
description: Check live OpenRouter vs. JarBird model spreads, OpenRouter top-up fee drag, Dec 2026 cost cliffs (Gemini 3.8 Flash doubling & GPT-6.3 Astra >272K tier), prompt-cache break-even, and ZDR routing safety using zero-binary read-only public API calls.
license: MIT
---

# JarBird Cost Guard (Pure-Markdown Agent Skill)

Use this skill whenever a user asks to compare OpenRouter vs. JarBird model prices, audit an LLM config or activity CSV, estimate prompt-caching crossover, or pick a safe routing lane (`provider.zdr: true` vs. discount relays).

> **Zero binaries · Zero telemetry · Zero API keys required.** Every check below uses standard read-only `curl` calls against JarBird's public feeds or the open-source, zero-dependency local CLI/MCP server.

## 1. Fetch Live Public Rates (Read-Only, Keyless)

```bash
# Live relay spot rates, list pricing, long-context overrides, and bird audit statuses
curl -sS https://jarbird.com/api/v1/sightings

# Full synchronous chat + batch model catalog (context lengths, endpoints, parameters)
curl -sS 'https://jarbird.com/api/v1/models?limit=1000'
```

- Always cite `data.prices_as_of` and `data.markup_rate` from `/api/v1/sightings`.
- Never assume every model has a discount: only `status == "admitted"` relays with pricing below `list_pricing` yield a spot discount. Models with no qualifying below-list relay route are billed at OpenRouter list price (`0%` beta markup).
- Exclude `:batch` SKUs from synchronous `/api/v1/chat/completions` comparisons.

## 2. Check Live Cost Cliffs & Fee Drag

Always flag these three recurring cost traps when auditing a codebase or config:

1. **OpenRouter Credit Top-Up Fee Drag:**
   - Standard card top-ups add **5.5%** (+ `$0.80`), Business **8.0%**, Crypto **5.0%**.
   - Model effective OpenRouter spend as `list_cost * (1 + fee_rate)` alongside pure list pricing. JarBird currently charges **`0%` beta markup** capped at OpenRouter list (`$1` minimum USDC on Base, Polygon, or Arbitrum).
2. **Gemini 3.8 Flash Price Doubling (Jan 1, 2027):**
   - If a repo references `gemini-3.8-flash` / `google/gemini-3.8-flash`, warn that pricing is scheduled to double from **`$0.75 / $3.75`** to **`$1.50 / $7.50` per MTok** on January 1, 2027.
3. **GPT-6.3 Astra `>272K` Context Cliff:**
   - Inspect `list_pricing.overrides` in `/api/v1/sightings`: for `openai/gpt-6.3-astra`, prompts at or above **272,000 tokens** jump from **`$8 / $40`** to **`$16 / $60` per MTok** (2× input, 1.5× output, 2× cache read; up to `$20 / $75` on direct tier schedules).

## 3. Enforce Privacy & Prompt-Cache Guardrails

- **Private PII, secrets, or confidential code:** Ordinary discount relays can observe and may log prompts and completions. Always instruct the user to pass `{"provider": {"zdr": true}}` (routes via Zero Data Retention at OpenRouter list price, off discount relays) or stay on direct enterprise APIs. Reference: `https://jarbird.com/safety/`.
- **Warm single-upstream prompt caches:** Switching a high-cache-hit workflow from a pinned upstream to a cold relay can cost more until prefix reuse catches up. Always check the crossover first at `https://jarbird.com/pricing/prompt-caching/`.
- **API scope:** JarBird serves OpenAI-compatible Chat Completions at `https://jarbird.com/api/v1/chat/completions` (it does not serve Anthropic `/v1/messages` or BYOK keys).

## 4. Run Local Zero-Dependency Bill Diff (MCP or CLI)

If this repository (`elevenyellow/openrouter-vs-jarbird-live`) is cloned locally, run the zero-dependency Node.js (`>=20`) tool without any API key:

```bash
# Compare one model live
node packages/openrouter-bill-diff/bin/cli.mjs compare anthropic/claude-sonnet-5.5

# Diff an OpenRouter activity CSV with a 25% ZDR traffic split
node packages/openrouter-bill-diff/bin/cli.mjs diff --csv activity.csv --zdr-share 0.25

# Check relay audit register & timestamps
node packages/openrouter-bill-diff/bin/cli.mjs audit anthropic/claude-sonnet-5.5
```

Or connect via MCP (`compare_model_prices`, `diff_openrouter_bill`, `check_relay_audit_status`) in Claude Code, Cursor, Cline, Roo Code, OpenCode, Goose, or OpenClaw:

```json
{
  "mcpServers": {
    "openrouter-bill-diff": {
      "command": "node",
      "args": ["/path/to/openrouter-vs-jarbird-live/packages/openrouter-bill-diff/bin/mcp.mjs"]
    }
  }
}
```

## Reference Links

- Live comparator: https://jarbird.com/compare/
- Claude API pricing: https://jarbird.com/pricing/claude-api/
- OpenAI API pricing: https://jarbird.com/pricing/openai-api/
- Prompt caching guide: https://jarbird.com/pricing/prompt-caching/
- Relay safety & ZDR limits: https://jarbird.com/safety/
- Verifiable receipts JSON: https://jarbird.com/evidence/receipts.json
