# Anthropic — Detailed Architecture Guide (TypeScript / Anthropic SDK (`@anthropic-ai/sdk`) Messages API)

## 1. Pinned Model Snapshots, Prompt Caching Breakpoints & Explicit `max_tokens`

- Pin explicit dated Anthropic model identifiers (e.g., `claude-sonnet-4-5-20250929`) and configure explicit `max_tokens` caps on every `messages.create` call so upgrades never silently shift latency or schema adherence.
- Place `cache_control: { type: 'ephemeral' }` breakpoints on stable system instructions and large shared tool schemas while keeping dynamic per-request user data strictly after the cached prefix.
- Log `usage.cache_read_input_tokens`, `usage.cache_creation_input_tokens`, and `usage.output_tokens` alongside the response `_request_id` header for cost attribution and support diagnostics.
- Keep stable tool definitions ordered identically across requests because mutating tool ordering or system prompt whitespace invalidates Anthropic prefix caches.
- Configure SDK client timeouts and bounded retry counts (`maxRetries: 2`) while propagating per-request `AbortSignal.timeout(...)` deadlines from upstream callers.

## 2. Forced Tool-Use Schema Enforcement & Exhaustive `stop_reason` Handling

- Extract typed JSON payloads by declaring a single strict tool schema (`additionalProperties: false`, explicit `required` array) with `tool_choice: { type: 'tool', name: '...' }` and validating the parsed tool input before returning.
- Switch exhaustively over `message.stop_reason` (`end_turn`, `tool_use`, `max_tokens`, `stop_sequence`, `refusal`), treating `max_tokens` truncation and `refusal` as explicit typed failure variants rather than corrupt data.
- Read `ANTHROPIC_API_KEY` exclusively on server runtimes via secret managers or process environment variables; never instantiate `@anthropic-ai/sdk` with `dangerouslyAllowBrowser: true` in production apps.
- Disable parallel tool calls (`disable_parallel_tool_use: true`) on single-record extraction endpoints so the model emits exactly one validated tool block per call.
- Separate untrusted external documents inside explicit XML delimiters within user turns rather than interpolating them into privileged `system` prompt blocks.
