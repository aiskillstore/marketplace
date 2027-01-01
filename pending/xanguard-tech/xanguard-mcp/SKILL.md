---
name: xanguard-mcp
description: Install and use the official @xanguard/mcp-server for live Twitter/X latency checks, watchlist management, stream tuning, and profile or tweet lookups in Claude Code, Cursor, Codex, and Windsurf.
---

# Xanguard MCP Server Skill

Use this skill to configure `@xanguard/mcp-server` in any MCP-compatible coding agent.

## Configuration (`stdio`)

```json
{
  "mcpServers": {
    "xanguard": {
      "command": "npx",
      "args": ["-y", "github:xanguard-tech/xanguard-mcp-server"],
      "env": {
        "XANGUARD_API_KEY": "dt_your_key_here"
      }
    }
  }
}
```

## Available Tools

1. `xanguard_live_latency` (no API key needed): Fetch hourly B2B WebSocket percentiles and 90-day uptime from `https://xanguard.tech/speed.json`.
2. `xanguard_status`, `xanguard_list_targets`, `xanguard_add_target`, `xanguard_remove_target`: Inspect plan usage and manage monitored handles.
3. `xanguard_configure_stream`: Set `ocr_mode` (`inline`, `followup`, `off`), `late_delivery`, `immediate`, and `timing`.
4. `xanguard_lookup_profile`, `xanguard_get_tweet`: Look up any public Twitter/X profile or tweet.
