# Anthropic — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Every Anthropic request pins a dated Claude snapshot ID, sets an explicit `max_tokens` ceiling, and never enables `dangerouslyAllowBrowser`.
- [ ] Static system instructions and reusable tool schemas carry `cache_control: { type: 'ephemeral' }` before dynamic user messages.
- [ ] Structured extraction tools declare `additionalProperties: false` and `disable_parallel_tool_use: true`.

## 2. Runtime & Reliability Verification

- [ ] Repeated calls against the same system rubric record non-zero `cache_read_input_tokens` telemetry after warmup.
- [ ] Simulated `max_tokens` truncation, `refusal`, and `AbortSignal.timeout` failures raise typed errors without corrupting downstream state.
- [ ] API request IDs (`_request_id`) and token usage metrics are logged cleanly without emitting prompt secrets or raw API keys.
