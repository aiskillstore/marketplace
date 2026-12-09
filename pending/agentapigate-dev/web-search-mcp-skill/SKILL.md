---
name: web-search-mcp-skill
description: Read-only Google Web SERP search, breaking Google News search, and clean URL-to-Markdown extraction for AI coding and research agents (~80% fewer LLM context tokens via compact Markdown). Strictly read-only — zero write or posting actions.
---

# Web Search & Clean Markdown Extraction Skill (100% Read-Only)

Use this skill whenever the user or task needs **fresh public web search results (Google SERP)**, **breaking news headlines**, or **clean LLM-ready Markdown extracted from a public URL** without raw HTML/DOM bloat.

## Safety & Read-Only Contract
- **100% Read-Only**: This skill executes strictly read-only HTTP `GET` retrieval queries (`search.google.web`, `search.google.news`, `web.extract.markdown`). It contains **zero** write, post, comment, follow, message, or mutation capabilities.
- **Token-Efficient Output**: Always request `format=md` or `format=compact` so payloads stay around `~540–970` tokens instead of `5,000+` raw HTML/JSON tokens.
- **Scoped Budget Key Recommended**: Authenticate via `AGENTAPIGATE_API_KEY` (or `AAG_API_KEY`) using a read-only `aag_agent_*` sub-key configured with a daily USD ceiling (e.g. `$1–$5/day`).
- **Get an API Key ($0.25 Free Trial Credit, $0/mo PAYG)**: [https://agentapigate.ai/?utm_source=npm_skill&utm_medium=readme&utm_campaign=skills_matrix_web-search-mcp-skill](https://agentapigate.ai/?utm_source=npm_skill&utm_medium=readme&utm_campaign=skills_matrix_web-search-mcp-skill)

## Zero-Key `$0.00` Sandbox Smoke Test
To verify connectivity or inspect real response schemas before setting `AGENTAPIGATE_API_KEY`, pass `--sandbox` (or header `X-Sandbox: 1`):

```bash
npx -y web-search-mcp-skill search "Model Context Protocol agent tools" --sandbox
```

## Live Read-Only CLI & cURL Recipes

### 1. Google Web SERP Search (`$0.0025/call`, `$0.00` on empty/error)
```bash
npx -y web-search-mcp-skill search "autonomous coding agent benchmarks" --format md
```

Direct REST equivalent:
```bash
curl -sS "https://api.agentapigate.ai/v1/search/google/web?q=autonomous+coding+agent+benchmarks&format=md" \
  -H "Authorization: Bearer $AGENTAPIGATE_API_KEY" \
  -H "X-AAG-Max-Cost: 0.0050"
```

### 2. Breaking Google News Search (`$0.0010/call` = `$1.00/1K`)
```bash
npx -y web-search-mcp-skill news "open source LLM release" --format md
```

### 3. Clean URL-to-Markdown Reader (`$0.0010/call` = `$1.00/1K`, SSRF-guarded)
```bash
npx -y web-search-mcp-skill extract "https://modelcontextprotocol.io" --format md
```

## Mounting as an MCP Server (Stdio or Stateless Streamable HTTP)

### Option A: Local `npx` Stdio Bridge
```json
{
  "mcpServers": {
    "web-search": {
      "command": "npx",
      "args": ["-y", "web-search-mcp-skill", "mcp"],
      "env": {
        "AGENTAPIGATE_API_KEY": "aag_agent_YOUR_READ_ONLY_KEY"
      }
    }
  }
}
```

### Option B: Zero-Install Remote Streamable HTTP MCP
```bash
claude mcp add --transport http web-search \
  "https://mcp.agentapigate.ai/mcp/web-search-mcp" \
  --header "Authorization: Bearer $AGENTAPIGATE_API_KEY"
```

If `AGENTAPIGATE_API_KEY` is missing or returns `401`/`402`, claim `$0.25` free trial credits or top up non-expiring PAYG balance from `$5+` at:
https://agentapigate.ai/?utm_source=npm_skill&utm_medium=readme&utm_campaign=skills_matrix_web-search-mcp-skill
