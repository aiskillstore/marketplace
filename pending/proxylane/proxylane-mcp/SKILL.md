---
name: proxylane-mcp
description: Connect and operate the ProxyLane MCP server (https://proxylane.dev/mcp) over Streamable HTTP and OAuth 2.1 in Claude Code, Codex, and Cursor. Use when a user wants to connect ProxyLane MCP, check account balances, verify residential exit IPs with Scamalytics fraud-score thresholds, provision antidetect browser or AI agent proxy fleets (Octo Browser, AdsPower, Dolphin Anty, URL/JSON), or quote and export static Native ISP proxies.
license: MIT
---

# ProxyLane MCP

By [ProxyLane](https://proxylane.dev?utm_source=skills.sh&utm_medium=referral&utm_campaign=agent-skills&utm_content=proxylane-mcp). Connect `https://proxylane.dev/mcp` over Streamable HTTP + OAuth 2.1 so coding agents can inspect balances, pre-check exit IP reputation, and provision residential or static Native ISP proxies without pasting API keys into chat.

References: [Turnkey MCP integrations](https://proxylane.dev/integrations) · [Proxy config generator](https://proxylane.dev/tools/proxy-config-generator) · [llms.txt](https://proxylane.dev/llms.txt)

## 1. Connect over Streamable HTTP + OAuth 2.1

Register the remote MCP endpoint once per workstation, then approve access in the browser OAuth 2.1 prompt.

**Claude Code:**

```sh
claude mcp add --scope user --transport http proxylane https://proxylane.dev/mcp
```

Start `claude`, run `/mcp`, choose `proxylane`, and click **Allow access** in the browser window.

**Codex:**

```sh
codex mcp add proxylane --url https://proxylane.dev/mcp && codex mcp login proxylane
```

**Cursor / MCP JSON (`.cursor/mcp.json` or `.mcp.json`):**

```json
{
  "mcpServers": {
    "proxylane": {
      "type": "http",
      "url": "https://proxylane.dev/mcp"
    }
  }
}
```

When routing local CLI fetchers or browser processes through an HTTP/SOCKS5 proxy in the same shell, keep local sockets direct:

```sh
export NO_PROXY="localhost,127.0.0.1,::1"
```

## 2. Security and confirmation rules

- **Never print secrets in chat.** Do not echo proxy passwords, full `scheme://user:password@host:port` URLs, OAuth tokens, or local antidetect API keys in chat replies, logs, or screenshots. Write credentials directly to gitignored `.env` / mode-`0600` local config files, or pass them straight to the user's approved local tool API, and present a redacted summary table.
- **Confirm before every spend or mutation.** Read-only checks (`get_account`, `residential_list_locations`, `residential_check_connection`, `isp_list_products`, `isp_quote_order`, `isp_list_orders`) are safe to run first, though each reputation check uses a small amount of traffic and one daily check slot. Always state the exact plan or USD total and wait for explicit user confirmation before calling `isp_place_order`, `isp_label_ips`, `residential_manage_proxy_list`, or mutating browser profiles.

## 3. Turnkey Residential Fleet workflow

Follow this sequence whenever provisioning proxies for antidetect browsers (Octo Browser, AdsPower, Dolphin Anty, BitBrowser, GeeLark) or multi-session scrapers and browser agents:

1. **Inspect the account (`get_account`).** Confirm `residential.proxies_ready` is `true`, check `residential.available_gb`, and note `ip_reputation_checks_left_today`. If `proxies_ready` is `false`, call `residential_top_up` with the requested GB and give the user the checkout link.
2. **Resolve exact location codes (`residential_list_locations`).** Pass uppercase two-letter `country` (for example `US`, `DE`, `GB`) to retrieve valid numeric `region`, `city`, and `isp` codes. Never guess location slugs.
3. **Pre-check every session (`residential_check_connection`).** Before assigning a session to a profile or browser context, call `residential_check_connection` with:
   - `country` (and `region`, `city`, `isp`, or `os` such as `macos`, `windows`, `android` when matching device TCP/IP fingerprints)
   - `protocol`: `"socks5"` or `"http"`
   - `session_mode`: `"sticky"`
   - `rotation_mode`: `"none"` for antidetect/account profiles so an offline home peer fails closed instead of jumping to an unchecked IP
   - `session_id`: alphanumeric slot ID (for example `ads01`, `octo01`)
   - `max_score`: `25` (or `10`–`20` for strict ad and merchant accounts)
   Require `ok: true` before using the session. Sticky checks warm UDP first so WebRTC/QUIC and TCP share one exit IP (`udp_ip_matches: true`), and automatically retry replacement session IDs (`r1`, `r2`) when a peer is offline, exceeds `max_score`, or mismatches UDP. Always use the `session_id` and `connection` returned by the passing check. If `ok: true` with `udp_supported: false`, disable WebRTC in that browser profile.
4. **Export in the target tool's format (`residential_create_connections`).** Generate connections using:
   - `format: "octo"` — Octo Browser API proxy payload
   - `format: "adspower"` — AdsPower `user_proxy_config` payload
   - `format: "dolphin"` — Dolphin Anty API proxy payload
   - `format: "url"` — `scheme://username:password@host:port` (or `"json"`, `"txt"`, `"csv"`, `"host-first"`, `"user-first"`, `"custom"` with `template`)
   Set `save_as_list: true` with `list_title` when the user wants the batch saved in the ProxyLane dashboard (note that replacement `r1`/`r2` sessions from step 3 should be tracked from the verified check output).
5. **Return a redacted audit table.** Report `Profile | Session ID | Exit IP | City & ISP | Scamalytics Score` with passwords omitted.

## 4. Static Native ISP workflow

Use Native ISP when accounts require a dedicated static IP rented for `30`, `60`, `90`, or `360` days with unlimited traffic:

1. **List catalog (`isp_list_products`).** Inspect available countries, product IDs, live `stock`, `terms_days`, and `fast_option`.
2. **Quote (`isp_quote_order`).** Pass `product`, `quantity`, and `days` (nothing is charged or reserved). Report `total_usd`, `price_per_ip_month_usd`, and `enough_balance`. If `shortfall_usd` > 0, share `add_funds_url` (or call `isp_add_funds`).
3. **Confirm before ordering.** Ask for explicit approval of `product`, `quantity`, `days`, and `total_usd` before calling `isp_place_order` with `expected_total_cents: total_cents` (or share `order_url` so the user places it in the dashboard).
4. **Export issued static IPs (`isp_list_orders`).** Filter by `status: "active"` (or `"soon"`) and request `format: "octo"`, `"adspower"`, `"dolphin"`, `"url"`, or `"json"` with `protocol: "socks5"` or `"http"`. Any `dead_ips` listed can be replaced for free in the dashboard.

## 5. Mobile 4G/5G guardrails

When `get_account` reports `mobile.available: true`:

- Pin `country` and carrier (`isp` from `mobile_list_locations`), not city.
- Create one sticky connection per profile once via `mobile_create_connections`, check stability via `mobile_check_connection` with that `session_id` (read `verdict` and `ip_changed`), and disable WebRTC — never send UDP probes through mobile gateways.

## 6. Troubleshoot and adapt

| Observation | Action |
| --- | --- |
| `threshold_not_met` or `udp_ip_mismatch` | Do not use the rejected session; re-run `residential_check_connection` with a fresh `session_id` prefix or a broader region/country |
| `"The proxy could not connect"` on an existing profile | Check `get_account` traffic first; if GB remains, the pinned `rotation_mode: "none"` device went offline — check a replacement `session_id` with the same city and `max_score: 25` |
| Daily reputation limit reached | Accounts include 200 reputation checks/day (`ip_reputation_checks_left_today` in `get_account`); retries count individually |
| Custom client or framework format needed | Use [Turnkey MCP playbooks](https://proxylane.dev/integrations), the [Proxy config generator](https://proxylane.dev/tools/proxy-config-generator), or [`llms.txt`](https://proxylane.dev/llms.txt) |
