# `web-search-mcp-skill`

**100% Read-Only Google SERP Search, Live News Search & Clean URL-to-Markdown Extraction `SKILL.md` + MCP Bridge** for Claude Code, Cursor, OpenAI Codex, Windsurf, and OpenClaw.

- **Zero Runtime Dependencies**: Lightweight ESM package (`Node.js >= 18`), works instantly via `npx`.
- **100% Strictly Read-Only**: Exposes only 3 read-only retrieval tools (`web_search_serp`, `news_search_live`, `extract_clean_markdown`). Zero write, post, comment, or mutation capabilities.
- **80%+ LLM Context Token Reduction**: Defaults to compact Markdown (`format=md`, `~540–970` tokens) instead of `5,000–18,000` raw HTML/JSON tokens.
- **`$0/mo` Non-Expiring PAYG + `$0.00` Zero-Key Sandbox**: Test immediately with `--sandbox` (`$0.00`), or claim `$0.25` free trial credits at **[AgentAPIGate.ai](https://agentapigate.ai/?utm_source=npm_skill&utm_medium=readme&utm_campaign=skills_matrix_web-search-mcp-skill)**.

---

## Quick Start

### 1. Install `SKILL.md` into Claude Code, Cursor, Codex, or Antigravity

Using the open `skills` CLI (`skills.sh` compatible):
```bash
npx skills add agentapigate-dev/web-search-mcp-skill
```

Or install directly via `npx` into `.agents/skills/` and `.claude/skills/`:
```bash
npx -y web-search-mcp-skill install-skill
```

### 2. Instant `$0.00` Zero-Key Sandbox Test
```bash
npx -y web-search-mcp-skill search "Model Context Protocol agent tools" --sandbox
```

### 3. Get Your Read-Only API Key (`$0.25` Free Trial Credit)
1. Sign in at **[https://agentapigate.ai/?utm_source=npm_skill&utm_medium=readme&utm_campaign=skills_matrix_web-search-mcp-skill](https://agentapigate.ai/?utm_source=npm_skill&utm_medium=readme&utm_campaign=skills_matrix_web-search-mcp-skill)** to receive `$0.25` in free live trial credits (`$0/month` subscription; `$0.00` charged on empty or failed requests).
2. Optional recommended safety best practice: mint a scoped `aag_agent_*` sub-key locked to `read_only=true` and a daily USD cap (e.g. `$2.00/day`).
3. Export your key:
```bash
export AGENTAPIGATE_API_KEY="aag_agent_your_read_only_key"
```

---

## Mounting as an MCP Server

### Claude Code CLI (1 Command)
```bash
claude mcp add web-search -e AGENTAPIGATE_API_KEY=$AGENTAPIGATE_API_KEY -- npx -y web-search-mcp-skill mcp
```

Or connect directly over stateless Streamable HTTP with zero local process:
```bash
claude mcp add --transport http web-search \
  "https://mcp.agentapigate.ai/mcp/web-search-mcp" \
  --header "Authorization: Bearer $AGENTAPIGATE_API_KEY"
```

### Cursor / Claude Desktop / Windsurf (`mcp.json`)
```json
{
  "mcpServers": {
    "web-search": {
      "command": "npx",
      "args": ["-y", "web-search-mcp-skill", "mcp"],
      "env": {
        "AGENTAPIGATE_API_KEY": "aag_agent_your_read_only_key"
      }
    }
  }
}
```

---

## Exposed Read-Only Tools

| Tool Name | Underlying Endpoint | Price (PAYG) | Description |
| :--- | :--- | :---: | :--- |
| `web_search_serp` | `GET /v1/search/google/web` | `$0.0025 / call` | Live Google Web SERP rankings, URLs, domains, and snippets (`format=md\|compact\|json`). |
| `news_search_live` | `GET /v1/search/google/news` | `$0.0010 / call` | Real-time Google News headlines, publishers, timestamps, and excerpts (`$1.00 / 1K`). |
| `extract_clean_markdown` | `GET /v1/web/extract/markdown` | `$0.0010 / call` | SSRF-guarded public URL to clean LLM Markdown + metadata (`$1.00 / 1K`). |

Empty result sets, HTTP 4xx/5xx upstream errors, and `sandbox: true` calls always settle at **`$0.0000`**.

---

## License

MIT © `agentapigate-dev`
