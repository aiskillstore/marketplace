# 0.1.1-preview
- Validate `state` as a string before membership check (fixes `TypeError` on list/dict `state`).
- Validate `id`, `payment_reference`, `audience`, and `task` as non-empty strings.
- Handle missing CLI arguments and malformed JSON gracefully with `INVALID_INPUT` JSON output and UTF-8 stdout encoding.
- Add `examples/case-7.json` and `scripts/test_strengths.py` regression suite.

# 0.1.0-preview
Independent evidence-led interview and local aggregation helper; synthetic examples. No host or market validation claimed.
