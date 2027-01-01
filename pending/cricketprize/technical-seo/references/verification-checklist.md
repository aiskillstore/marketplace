# Technical SEO — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Every indexable page renders a single absolute HTTPS self-referencing `<link rel="canonical">` in initial SSR HTML.
- [ ] Localized pages emit reciprocal `hreflang` links across all sibling locales plus `hreflang="x-default"` pointing to HTTP `200` targets.
- [ ] JSON-LD `<script type="application/ld+json">` uses a linked `@graph` whose price, SKU, and availability match visible content.
- [ ] XML sitemaps contain strictly canonical `200 OK` indexable URLs without `noindex`, redirect, or parameterized duplicates.
- [ ] Above-the-fold LCP hero media declares `<link rel="preload" as="image" fetchpriority="high">` with explicit layout dimensions.

## 2. Runtime & Reliability Verification

- [ ] Fetching raw SSR HTML via `curl` without JavaScript execution confirms `<title>`, `rel="canonical"`, `hreflang`, and JSON-LD are present.
- [ ] Automated JSON-LD linter parses every `<script type="application/ld+json">` block with zero Schema.org syntax or required-field errors.
- [ ] Crawler audit reports zero redirect chains (`> 1` hop), zero orphan `hreflang` return-tag errors, and Lighthouse SEO score `100`.
