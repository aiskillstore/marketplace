# Claude Agent Kit — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] System instructions and final tool definition include `cache_control: { type: 'ephemeral' }` for multi-turn cache hits.
- [ ] Agent loop enforces hard `maxTurns`, `maxTotalTokens`, `MAX_TOOL_OUTPUT_CHARS`, and `AbortSignal` cancellation.
- [ ] Every `tool_use` block resolves through an explicit `ReadonlyMap` registry and returns correlated `tool_result` blocks with `is_error: true` on failure.

## 2. Runtime & Reliability Verification

- [ ] Simulated unknown tool invocation returns `is_error: true` without crashing the Messages API turn sequence.
- [ ] Aborting the caller `AbortSignal` cancels in-flight Anthropic HTTP requests and stops subsequent tool execution.
- [ ] Token usage telemetry confirms cache-read hits on turns 2+ and deterministic termination when `maxTotalTokens` is crossed.
