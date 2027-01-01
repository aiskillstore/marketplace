# SEO Kit — Detailed Architecture Guide (TypeScript / Schema.org JSON-LD Graph, Canonical URLs, Hreflang & Sitemap Sharding)

## 1. Canonical URL Hygiene & XSS-Safe JSON-LD Serialization

- Normalize every canonical URL to lowercase scheme/host, remove fragments, strip marketing tracking query parameters (`utm_*`, `gclid`, `fbclid`), and sort allowlisted semantic query keys deterministically.
- Escape `<`, `>`, and `&` as Unicode sequences (`\u003c`, `\u003e`, `\u0026`) whenever embedding `JSON.stringify(...)` JSON-LD inside HTML `<script type='application/ld+json'>` tags to eliminate XSS breakouts.
- Model multi-entity page metadata inside a single Schema.org `@context` `@graph` linked by stable `@id` URIs (`WebSite`, `WebPage`, `BreadcrumbList`, `SoftwareApplication` / `Article`).
- Ensure every paginated, filtered, or faceted URL declares either a self-canonical with indexable unique value or explicit `noindex, follow` robots meta rather than contradictory signals.
- Validate generated JSON-LD graphs in CI against required Schema.org properties (headline, canonical `@id`, ISO-8601 `dateModified`, valid `BreadcrumbList` positions).

## 2. Reciprocal Hreflang Maps & 50,000-URL Sitemap Sharding

- Emit bidirectional `hreflang` alternate sets pairing valid BCP-47 locale tags (`en`, `de`, `ja`) with a mandatory `x-default` fallback pointing to the default international landing URL.
- Partition XML sitemaps strictly at or below the protocol ceiling (`50_000` URLs and `50 MiB` uncompressed per file) behind a root `<sitemapindex>` listing only HTTP `200` canonical indexable URLs.
- Populate `<lastmod>` strictly from genuine content modification timestamps rather than synthetic build-time `new Date()` values that destroy crawl-budget trust.
- Keep `robots.txt` clean with explicit `Sitemap:` directives pointing at the canonical HTTPS sitemap index and never block CSS/JS assets required for Googlebot rendering.
- XML-escape `&`, `<`, `>`, `"`, and `'` in every `<loc>` URL before emitting sitemap XML files.
