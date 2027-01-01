# SEO Kit — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] `normalizeCanonicalUrl` enforces HTTPS, lowercased hostnames, sorted non-tracking query parameters, and stripped fragments.
- [ ] JSON-LD serialization escapes `<`, `>`, and `&` via Unicode escapes inside a single Schema.org `@graph` linked by stable `@id` URIs.
- [ ] `hreflang` builders enforce `x-default` fallback entries and sitemap sharding caps every file strictly at `50_000` URLs.

## 2. Runtime & Reliability Verification

- [ ] XSS test passing `</script><script>alert(1)</script>` inside `input.title` confirms `serializeSafeJsonLd` emits zero raw `<` characters.
- [ ] Canonical test confirms URLs differing only in `utm_source` or query parameter order normalize to byte-identical canonical strings.
- [ ] Sitemap shard test on 120,000 entries yields exactly 3 shards sized 50,000 / 50,000 / 20,000.
