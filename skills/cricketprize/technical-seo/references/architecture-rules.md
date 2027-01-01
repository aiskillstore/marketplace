# Technical SEO — Detailed Architecture Guide (HTML / Canonical Link Graphs, JSON-LD Schema.org Structured Data, Crawl Directives & CWV)

## 1. Canonical Consolidation, Bidirectional hreflang & Crawl Hygiene

- Emit exactly one absolute HTTPS self-referencing `<link rel="canonical">` on every indexable page, stripping tracking parameters (`utm_*`, `fbclid`, sort facets) so link equity never fractures across duplicate URLs.
- Implement `hreflang` alternates symmetrically across every locale variant (each page links to itself, all sibling locales, and `hreflang="x-default"`) using canonical absolute URLs that return HTTP `200`.
- Include solely canonical, indexable `200 OK` URLs inside XML sitemaps (`<= 50,000` URLs / `50 MiB` uncompressed per shard with accurate `<lastmod>` dates); never mix `noindex`, `301`, or `404` URLs into sitemaps.
- Use `robots.txt` strictly to conserve crawl budget on infinite facet/search traps and use `<meta name="robots" content="noindex, follow">` (or `X-Robots-Tag`) when removing already-discovered URLs from search indexes.
- Avoid redirect chains (`A -> B -> C`) by updating internal links and old redirects directly to the final canonical destination with permanent `301`/`308` status codes.
- Return authentic HTTP `404` or `410` responses for permanently removed catalog pages rather than soft-404 `200 OK` empty shells that waste crawl budget.
- Render critical metadata (`<title>`, `<meta name="description">`, `rel="canonical"`, `<h1>`, and JSON-LD) directly in initial SSR HTML so crawlers never depend on delayed client hydration.

## 2. Validated Schema.org JSON-LD @graph & Core Web Vitals Signals

- Consolidate structured data into a single `<script type="application/ld+json">` `@graph` referencing stable `@id` URIs (`#organization`, `#breadcrumb`, `#product`) whose prices, availability, and titles match visible page copy verbatim.
- Validate JSON-LD output in CI against strict JSON parsing and Schema.org required-property contracts so trailing commas, unescaped quotes, or mismatched currencies never disqualify rich results.
- Preload the primary above-the-fold LCP hero image (`<link rel="preload" as="image" fetchpriority="high">`) and declare explicit `width`/`height` or CSS `aspect-ratio` dimensions to keep CLS `< 0.1`.
- Keep `<title>` tags unique (50-60 characters) and meta descriptions compelling (130-155 characters), paired with matching Open Graph (`og:url`, `og:title`, `og:image`) tags for social crawlers.
- Audit paginated archives using clean self-referencing canonicals (`?page=2` canonicalizes to `?page=2`, never collapsing page 2+ onto page 1) with clear `<a href>` pagination links.
- Monitor Google Search Console / server crawler logs for rising `5xx` errors, spiked `Crawl-delay` latency, or unexpected canonical overrides (`Google-selected canonical != user-declared canonical`).
- Serve compressed Brotli/Gzip HTML with fast TTFB (`< 200ms` at CDN edge) and defer non-critical third-party analytics tags so Interaction to Next Paint (INP) stays under `200ms`.
