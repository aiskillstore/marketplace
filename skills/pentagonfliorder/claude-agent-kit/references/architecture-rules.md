# Claude Agent Kit — Detailed Architecture Guide (TypeScript / Anthropic Messages API, Bounded Tool Loop, Prompt Caching & Budgets)

## 1. Bounded Tool-Use Loop, Strict Allowlists & Correlated Results

- Cap every agent invocation with explicit `maxTurns`, cumulative `maxTotalTokens`, and an `AbortSignal` deadline so malformed tool loops fail closed instead of burning unbounded API credits.
- Resolve every `tool_use` block exclusively through a frozen tool registry map, returning `{ type: 'tool_result', tool_use_id, is_error: true, content }` for unknown names or schema rejections instead of throwing mid-turn.
- Return every `tool_result` block in the immediately following `user` message matching the exact `tool_use.id` order expected by the Anthropic Messages API contract.
- Truncate oversized tool stdout/JSON outputs to a deterministic byte ceiling with an explicit truncation notice so one noisy command cannot blow out the context window.
- Keep read-only inspection tools separate from state-mutating tools and require explicit policy approval hooks before invoking write operations.

## 2. Prompt Cache Anchoring, Structured Errors & Observability

- Mark static system instructions and the final entry of the tool definition array with `cache_control: { type: 'ephemeral' }` to maximize cache-read hit rates across multi-step tool turns.
- Pin explicit dated Anthropic model identifiers and `max_tokens` per workload profile rather than relying on moving aliases in production.
- Record per-turn `input_tokens`, `output_tokens`, `cache_read_input_tokens`, `stop_reason`, and tool latency for deterministic cost attribution and regression alerts.
- Handle `stop_reason === 'max_tokens'` explicitly instead of silently presenting a truncated assistant answer as complete.
- Keep `ANTHROPIC_API_KEY` solely in server-side runtime environment variables and scrub tool payloads before writing structured audit logs.
