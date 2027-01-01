---
name: technical-seo
description: "Production technical SEO engineering covering self-referencing canonicals, bidirectional hreflang clusters, Schema.org JSON-LD @graph validation, robots/sitemap crawl-budget governance, and Core Web Vitals signals."
license: MIT
metadata:
  category: "Growth And Technical SEO"
  version: "2.4.0"
---

# Technical SEO

Production technical SEO engineering covering self-referencing canonicals, bidirectional hreflang clusters, Schema.org JSON-LD @graph validation, robots/sitemap crawl-budget governance, and Core Web Vitals signals.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-technical-seo.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/technical-seo/scripts/check-technical-seo.mjs --json || node "$HOME/.agents/skills/technical-seo/scripts/check-technical-seo.mjs" --json || node "%USERPROFILE%/.agents/skills/technical-seo/scripts/check-technical-seo.mjs" --json || node .claude/skills/technical-seo/scripts/check-technical-seo.mjs --json || node .cursor/skills/technical-seo/scripts/check-technical-seo.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/technical-seo/scripts/check-technical-seo.mjs`, `.claude/skills/technical-seo/scripts/check-technical-seo.mjs`, `.cursor/skills/technical-seo/scripts/check-technical-seo.mjs` and global `-g` installs at `~/.agents/skills/technical-seo/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Auditing HTML `<head>` templates for canonical URL consolidation, duplicate-parameter traps, and robots directives
- Implementing bidirectional `hreflang` international link clusters (`en-US`, `de-DE`, `x-default`) across localized sites
- Authoring validated Schema.org JSON-LD `@graph` markup (`Organization`, `BreadcrumbList`, `Product`, `Article`)
- Optimizing XML sitemaps, `robots.txt` crawl-budget governance, and clean `301`/`410` HTTP status semantics
- Fixing Core Web Vitals bottlenecks (LCP hero preloading, CLS aspect-ratio reservations, INP script deferral)
- Eliminating JavaScript-only rendering gaps by verifying SSR HTML contains title, canonical, headings, and JSON-LD

## Architecture & Implementation Rules

### 1. Canonical Consolidation, Bidirectional hreflang & Crawl Hygiene
- Emit exactly one absolute HTTPS self-referencing `<link rel="canonical">` on every indexable page, stripping tracking parameters (`utm_*`, `fbclid`, sort facets) so link equity never fractures across duplicate URLs.
- Implement `hreflang` alternates symmetrically across every locale variant (each page links to itself, all sibling locales, and `hreflang="x-default"`) using canonical absolute URLs that return HTTP `200`.
- Include solely canonical, indexable `200 OK` URLs inside XML sitemaps (`<= 50,000` URLs / `50 MiB` uncompressed per shard with accurate `<lastmod>` dates); never mix `noindex`, `301`, or `404` URLs into sitemaps.
- Use `robots.txt` strictly to conserve crawl budget on infinite facet/search traps and use `<meta name="robots" content="noindex, follow">` (or `X-Robots-Tag`) when removing already-discovered URLs from search indexes.

### 2. Validated Schema.org JSON-LD @graph & Core Web Vitals Signals
- Consolidate structured data into a single `<script type="application/ld+json">` `@graph` referencing stable `@id` URIs (`#organization`, `#breadcrumb`, `#product`) whose prices, availability, and titles match visible page copy verbatim.
- Validate JSON-LD output in CI against strict JSON parsing and Schema.org required-property contracts so trailing commas, unescaped quotes, or mismatched currencies never disqualify rich results.
- Preload the primary above-the-fold LCP hero image (`<link rel="preload" as="image" fetchpriority="high">`) and declare explicit `width`/`height` or CSS `aspect-ratio` dimensions to keep CLS `< 0.1`.
- Keep `<title>` tags unique (50-60 characters) and meta descriptions compelling (130-155 characters), paired with matching Open Graph (`og:url`, `og:title`, `og:image`) tags for social crawlers.

### 3. Reference Pattern (`src/seo/product-detail-head.html`)

```html
<!doctype html>
<html lang="en-US">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Ledger Dock Pro — USB-C Hardware Signing Dock | Example Shop</title>
  <meta name="description" content="Air-gapped USB-C hardware signing dock with dual-element verification, aluminum chassis, and deterministic firmware builds." />
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />

  <link rel="canonical" href="{{CANONICAL_ORIGIN}}/en-us/hardware/ledger-dock-pro" />
  <link rel="alternate" hreflang="en-US" href="{{CANONICAL_ORIGIN}}/en-us/hardware/ledger-dock-pro" />
  <link rel="alternate" hreflang="de-DE" href="{{CANONICAL_ORIGIN}}/de-de/hardware/ledger-dock-pro" />
  <link rel="alternate" hreflang="fr-FR" href="{{CANONICAL_ORIGIN}}/fr-fr/hardware/ledger-dock-pro" />
  <link rel="alternate" hreflang="x-default" href="{{CANONICAL_ORIGIN}}/en-us/hardware/ledger-dock-pro" />

  <link rel="preload" as="image" href="{{CDN_ORIGIN}}/img/ledger-dock-pro-hero.avif" fetchpriority="high" />
  <meta property="og:type" content="product" />
  <meta property="og:title" content="Ledger Dock Pro — USB-C Hardware Signing Dock" />
  <meta property="og:url" content="{{CANONICAL_ORIGIN}}/en-us/hardware/ledger-dock-pro" />
  <meta property="og:image" content="{{CDN_ORIGIN}}/img/ledger-dock-pro-og.jpg" />
  <meta name="twitter:card" content="summary_large_image" />

  <script type="application/ld+json">
  {
    "@context": "{{SCHEMA_ORG_CONTEXT}}",
    "@graph": [
      {
        "@type": "Organization",
        "@id": "{{CANONICAL_ORIGIN}}/#organization",
        "name": "Example Hardware Shop",
        "url": "{{CANONICAL_ORIGIN}}/"
      },
      {
        "@type": "BreadcrumbList",
        "@id": "{{CANONICAL_ORIGIN}}/en-us/hardware/ledger-dock-pro#breadcrumb",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "{{CANONICAL_ORIGIN}}/en-us/" },
          { "@type": "ListItem", "position": 2, "name": "Hardware", "item": "{{CANONICAL_ORIGIN}}/en-us/hardware" },
          { "@type": "ListItem", "position": 3, "name": "Ledger Dock Pro" }
        ]
      },
      {
        "@type": "Product",
        "@id": "{{CANONICAL_ORIGIN}}/en-us/hardware/ledger-dock-pro#product",
        "name": "Ledger Dock Pro",
        "sku": "LDP-2026-USBC",
        "brand": { "@id": "{{CANONICAL_ORIGIN}}/#organization" },
        "image": ["{{CDN_ORIGIN}}/img/ledger-dock-pro-hero.avif"],
        "offers": {
          "@type": "Offer",
          "url": "{{CANONICAL_ORIGIN}}/en-us/hardware/ledger-dock-pro",
          "priceCurrency": "USD",
          "price": "189.00",
          "availability": "{{SCHEMA_ORG_CONTEXT}}/InStock"
        },
        "aggregateRating": { "@type": "AggregateRating", "ratingValue": "4.8", "reviewCount": "412" }
      }
    ]
  }
  </script>
</head>
</html>
```

## Technical SEO Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Technical SEO modules, use the bundled read-only workspace inspector to inspect `src/seo/product-detail-head.html`, `public/robots.txt`, `package.json`, target `*.html` files, and Technical SEO architectural gates (`selfReferencingCanonicalAndRobotsMeta`, `reciprocalHreflangWithXDefault`, `linkedSchemaOrgJsonLdGraph`, `noConflictingNoindexWithCanonicalProductPageHygiene`) before modifying files:

```console
node .agents/skills/technical-seo/scripts/check-technical-seo.mjs --json
```

*(If loaded from `.cursor/skills/technical-seo` or `.claude/skills/technical-seo`, run the corresponding `scripts/check-technical-seo.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`technicalSeoHtmlHeadReady`, `targetFilesFound`, `selfReferencingCanonicalAndRobotsMeta`, `reciprocalHreflangWithXDefault`, `linkedSchemaOrgJsonLdGraph`, `noConflictingNoindexWithCanonicalProductPageHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `technicalSeoHtmlHeadReady`, `targetFilesFound`, `selfReferencingCanonicalAndRobotsMeta`, `reciprocalHreflangWithXDefault`, `linkedSchemaOrgJsonLdGraph`, or `noConflictingNoindexWithCanonicalProductPageHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Technical SEO manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect SSR `<head>` markup, canonical/hreflang reciprocity, `robots.txt`/sitemap coverage, and JSON-LD validity before modifying SEO templates. Run `node .agents/skills/technical-seo/scripts/check-technical-seo.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/technical-seo/scripts/check-technical-seo.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
