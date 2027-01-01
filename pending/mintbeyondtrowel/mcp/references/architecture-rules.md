# MCP — Detailed Architecture Guide (TypeScript / Model Context Protocol Client (`@modelcontextprotocol/sdk`))

## 1. Strict Transport Lifecycles, Stdio Isolation & Capability Negotiation

- Initialize MCP clients with explicit client identity (`name`, `version`) and minimal declared capabilities, validating server `tools`/`resources` support before issuing domain requests.
- Isolate stdio server child processes with explicit environment allowlists (stripping unrelated host secrets), pipe `stderr` to structured host logs, and guarantee `client.close()` teardown in `finally` / `SIGTERM` handlers.
- Pin Streamable HTTP MCP endpoints to explicit HTTPS origins with bearer/OAuth session management and reject untrusted redirects or unauthenticated local wildcard binds.
- Treat `listTools()` descriptors and tool outputs from external MCP servers as untrusted data: sanitize or bound description lengths and apply an explicit host-side tool allowlist before exposing tools to models.
- Re-fetch tool manifests only when `notifications/tools/list_changed` fires or a bounded TTL expires rather than calling `listTools()` redundantly on every single model turn.

## 2. Per-Call Timeout Budgets, Payload Ceilings & Structured Error Mapping

- Attach an explicit `AbortController` / request timeout to every `client.callTool(...)` invocation so a stalled MCP server never blocks the agent orchestration loop indefinitely.
- Inspect `result.isError` and validate returned `content` blocks (`text`, `resource`, `structuredContent`) against strict byte ceilings before feeding output back into model context.
- Require explicit human confirmation in the host UI whenever a tool omits `readOnlyHint: true` or advertises `destructiveHint: true` / `openWorldHint: true`.
- Emit structured telemetry per MCP call recording server ID, tool name, elapsed latency, payload byte size, and `isError` outcome without logging raw sensitive tool arguments.
- Run integration smoke tests against a local mock MCP server verifying clean initialization, timeout cancellation, and zero orphaned child processes on disconnect.
