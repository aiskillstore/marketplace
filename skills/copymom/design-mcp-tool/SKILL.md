---
name: design-mcp-tool
description: "A small set of clear tools that an agent can choose between and use safely. Use before you wrap a whole REST API one endpoint at a time."
---

# Design the tools for an MCP server

Ask for any of these that are missing before you start: system, requests.

Design the tools for an MCP server that lets an agent work with {{system}}. Start from the requests people will make: {{requests}}. Propose as few tools as will do, each with a name, a one-sentence description that says when to use it, its inputs with limits, and a short example result. Mark which only read. For anything that changes or deletes data, say how it can be undone and what permission it needs. Keep results small and say how to ask for more. List what you left out and why.

Design from the request, not from the API. People ask for an answer, not for an endpoint.
