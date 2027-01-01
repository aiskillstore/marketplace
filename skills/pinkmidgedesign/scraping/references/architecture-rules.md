# Scraping — Detailed Architecture Guide (Python / `urllib.robotparser`, Per-Host Rate Limiting, Conditional `ETag` & HTML/JSON-LD Extraction)

## 1. Protocol Compliance, Politeness Throttling & Bounded I/O

- Check target origins against `urllib.robotparser.RobotFileParser` (respecting crawl-delay directives) and send an honest, descriptive `User-Agent` header on every request.
- Enforce per-host request spacing, bounded socket timeouts, redirect limits, and a strict `MAX_RESPONSE_BYTES` read cap so rogue or infinite responses cannot exhaust worker memory.
- Cache response `ETag` / `Last-Modified` validators and send `If-None-Match` on repeat crawls so unchanged pages return lightweight `304 Not Modified` responses.
- Honor `429 Too Many Requests` and `503 Service Unavailable` `Retry-After` headers with jittered exponential backoff rather than hammering degraded origins.
- Canonicalize discovered links with `urljoin` and `urldefrag`, restricting fetches strictly to `http`/`https` schemes and an explicit host allowlist.

## 2. Structured-First Extraction & Resilient Schema Normalization

- Prefer machine-readable `<script type="application/ld+json">` blocks, Open Graph tags, and semantic headings over brittle positional CSS selectors whenever available.
- Normalize extracted URLs, whitespace, and character encodings deterministically, returning typed records with explicit capture timestamps and source URLs.
- Run fixture-based regression tests against archived HTML snapshots so upstream markup changes trigger immediate parser alerts instead of silently emitting blank fields.
- Use headless browsers (Playwright) strictly for pages that require client-side rendering after confirming no static HTML, sitemap, or public JSON endpoint exists.
- Persist raw fetch status, content hash, and extraction metrics separately so failed parses can be replayed offline without re-crawling origin servers.
