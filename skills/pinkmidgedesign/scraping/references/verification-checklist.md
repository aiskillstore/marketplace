# Scraping — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Fetcher enforces `RobotFileParser` allow checks, explicit `User-Agent` identification, and per-host crawl-delay pacing.
- [ ] HTTP reads enforce strict socket timeouts, `MAX_RESPONSE_BYTES` ceilings, and `http`/`https`-only canonical URL resolution.
- [ ] Conditional `If-None-Match` caching and offline HTML snapshot parser fixtures are wired into automated CI checks.

## 2. Runtime & Reliability Verification

- [ ] Disallowed paths raise `PermissionError` prior to opening a network socket and `304 Not Modified` responses short-circuit cleanly.
- [ ] Malformed JSON-LD script blocks degrade safely without crashing extraction of remaining structured elements.
- [ ] Oversized responses fail closed before allocating unbounded memory buffers.
