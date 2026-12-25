---
name: mcp-tool-change-monitor
description: "Watches MCP servers for tool changes, rug pulls and tool poisoning, and audits public Agent Skills (SKILL.md) with an alert when a skill changes. Use when an agent depends on third-party MCP servers or Agent Skills and needs to detect changed tools, permission escalations or risky skill patterns. Paid on Apify, pay per event; does not require a Base USDC wallet."
license: MIT
compatibility: Needs the Apify MCP server (https://mcp.apify.com) or the Apify API, and an Apify account (runs are paid per event on Apify).
metadata:
  publisher: xsi
  actor: xsi/mcp-tool-change-monitor
  store-url: https://apify.com/xsi/mcp-tool-change-monitor
  pricing-checked: "2026-12-25 10:44 Europe/Brussels"
---

# MCP Tool Change & Agent Skills Security Monitor

Apify Actor `xsi/mcp-tool-change-monitor` by xsi. Store page: https://apify.com/xsi/mcp-tool-change-monitor

This Actor is paid on Apify, pay per event. It does not require a Base USDC wallet: the run is billed to the Apify account that runs it.

Watches MCP servers for tool changes, rug pulls and tool poisoning, and audits public Agent Skills (SKILL.md) with an alert when a skill changes.

## When to use it

- An agent depends on third-party MCP servers or Agent Skills and needs to detect changed tools, permission escalations or risky skill patterns.

## When not to use it

- The task needs to call tools on the server: tools mode is read-only (initialize and tools/list).
- The server or skill source is private or local: private and local addresses are refused.

## How to call it through the Apify MCP server

Connect the Apify MCP server with this Actor pinned as its own tool: `https://mcp.apify.com?tools=xsi/mcp-tool-change-monitor` (it then appears as the tool `xsi--mcp-tool-change-monitor`), or use the default tools and run it with `call-actor`.

1. Optional: `fetch-actor-details` with `{"actor": "xsi/mcp-tool-change-monitor"}` to read the current input schema, README and pricing.
2. Run it with `call-actor`. Run limits go in `callOptions`, not in the Actor input; `maxTotalChargeUsd` caps what the run can charge.

```json
{
  "actor": "xsi/mcp-tool-change-monitor",
  "input": {
    "mode": "tools",
    "mcpUrls": [
      "https://compare.ac/api/mcp"
    ]
  },
  "waitSecs": 30,
  "callOptions": {
    "maxTotalChargeUsd": 0.5
  }
}
```

3. `call-actor` returns the run status and storage IDs, not the results. Read them with `get-dataset-items` and the run's `datasetId` (supports `limit`, `offset`, `fields`). If the run is not finished within `waitSecs` (0-45 s), poll it with `get-actor-run`; for long jobs start with `waitSecs: 0`.

The input schema (default build 1.2.7, read 2026-12-25) lists no required field. `mode` prefill is `tools`; `mcpUrls` prefill is `https://compare.ac/api/mcp`. Other schema fields include `serverNames` (registry names, looked up for free), `skillUrls` (prefill `https://github.com/anthropics/skills/tree/main/skills/pdf`, skills mode), `onlyChanges` (default false), `minSeverity` (default `low`), `stateStore`, `resetState` (default false), `includeSnapshot` (default false), `includeMarkdown` (default true), `timeoutSecs` (default 15), `maxConcurrency` (default 5), `maxServers` (default 500), `maxSkills` (default 200), `githubToken`, `body` and `contentType`. The example uses only fields from that schema.

Plain HTTP alternative: `POST https://api.apify.com/v2/acts/xsi~mcp-tool-change-monitor/run-sync-get-dataset-items` with the same input as JSON and `Authorization: Bearer <APIFY_TOKEN>`.

## Price (pay per event, paid on Apify)

Read from the public Apify API (`https://api.apify.com/v2/acts/xsi~mcp-tool-change-monitor`, `pricingInfos`) on 2026-12-25 10:44 Europe/Brussels. Current pricing model `PAY_PER_EVENT`, in effect since 2026-11-29. Prices are per event, in USD, by Apify plan (FREE, BRONZE, SILVER, GOLD). Minimum value for `maxTotalChargeUsd`: $0.01. Payment is on Apify; no Base USDC wallet is required.

| Event | Title | Price per event | What is charged / free |
|---|---|---|---|
| `check` | MCP server checked | FREE $0.001 / BRONZE $0.0009 / SILVER $0.0008 / GOLD $0.0007 | One MCP server whose tool list was read (read-only initialize + tools/list) and compared with the previous snapshot: added, removed and changed tools, input-schema breaking changes, permission escalations, and tool-poisoning risk flags. The first check stores the baseline. Unreachable, authentication-required and non-MCP servers, invalid inputs and registry lookups are free. |
| `skill-audited` | Agent Skill audited | FREE $0.01 / BRONZE $0.009 / SILVER $0.008 / GOLD $0.007 | Skills mode: one public Agent Skill (a SKILL.md folder from GitHub, or a SKILL.md URL) read and statically audited for the first time: remote code execution (curl / sh), secret or environment exfiltration, hidden instructions (invisible Unicode, HTML comments, 'ignore previous instructions'), persistence, destructive commands and excessive allowed-tools, with a safety score and findings. The skill is stored as the baseline for change alerts. Unchanged and removed skills, unreachable sources and invalid inputs are free. |
| `skill-changed` | Agent Skill changed | FREE $0.005 / BRONZE $0.0045 / SILVER $0.004 / GOLD $0.0035 | Skills mode: one previously audited Agent Skill whose files changed since the last run, re-audited and diffed: files added, removed or rewritten, description changes, newly pre-approved tools (permission escalation) and new risk findings. Unchanged skills are free. |

On the FREE plan, 1,000 events of `check` cost $1.00. Pay per result. No xsi subscription; volume discount tiers require a paid Apify plan. Prices can change with Apify's notice period: check the Store page or `fetch-actor-details` before a large run.

## Limits

- Tools mode: every successful check is charged, even when `onlyChanges` hides unchanged rows, because the snapshot is updated (input schema).
- Skills mode: unchanged and removed skills, unreachable sources and invalid inputs are free (pricing).
- Up to `maxServers` (default 500) servers or `maxSkills` (default 200) skills per run; the maximum cost per run is always respected (input schema).

## Facts about this tool

- Public on the Apify Store (`isPublic` true); users in the last 30 days: 0 (API, 2026-12-25). It is a new tool without reviews yet.
- Source of every fact in this file: the public Apify API (Actor record, default build input schema and default build README). Report errors at https://github.com/xsi-hq/xsi-agent-tools/issues
- Publisher site: https://xsi-ai.com
