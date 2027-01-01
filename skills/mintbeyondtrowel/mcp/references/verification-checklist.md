# MCP — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] MCP client transport passes a minimal explicit environment dictionary and pipes `stderr` cleanly instead of polluting JSON-RPC `stdout`.
- [ ] Host-side configuration enforces an explicit `allowedTools` set and caps returned tool payload size (`MAX_RESULT_BYTES`).
- [ ] Every `callTool` invocation enforces an explicit `AbortController` timeout and validates `response.isError`.

## 2. Runtime & Reliability Verification

- [ ] Calling a tool absent from `allowedTools` rejects fail-closed before sending any JSON-RPC frame.
- [ ] Simulating a stalled MCP server triggers clean abort cancellation at `timeoutMs` without hanging the event loop.
- [ ] Calling `session.close()` terminates the child stdio server process with zero zombie handles remaining.
