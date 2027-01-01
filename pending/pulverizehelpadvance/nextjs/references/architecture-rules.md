# Next.js — Detailed Architecture Guide (Next.js 15 App Router / Async `params`, Tag Revalidation, `<Suspense>` Streaming & Metadata)

## 1. Server-First App Router Architecture & Parallel Streaming

- Keep page shells, data loaders, and layout chrome strictly server-rendered, pushing interactive client module boundaries down to the smallest leaf widgets that truly require browser events.
- Await dynamic `params` and `searchParams` props explicitly in Next.js 15+ route handlers, pages, and `generateMetadata` functions rather than treating them as synchronous objects.
- Eliminate sequential waterfalls by kicking off independent backend requests concurrently with `Promise.all` and wrapping slow secondary sections inside dedicated `<Suspense>` boundaries.
- Import `server-only` in database and secret-bearing service modules so accidental imports into client bundles fail immediately at build time.
- Guard invalid dynamic route parameters early with `notFound()` from `next/navigation` so crawlers receive genuine HTTP `404` responses rather than empty shell pages.

## 2. Intentional Caching, Tag Invalidation & Metadata Integrity

- Tag every cacheable `fetch` call with domain-scoped `next: { revalidate, tags }` keys and trigger targeted invalidation via `revalidateTag()` inside authenticated mutation handlers.
- Declare explicit `generateMetadata()` exports with canonical URLs, accurate titles, and clean Open Graph fields derived from validated server data.
- Pair every route segment with tailored `loading.tsx`, `error.tsx`, and `not-found.tsx` files so partial failures degrade gracefully without leaking stack traces.
- Audit client bundle sizes with `@next/bundle-analyzer` to verify heavy markdown, charting, or date libraries never leak into shared initial chunks.
- Use `next/image` with explicit dimensions or `sizes` hints and `next/font` self-hosted font loading to prevent CLS regressions on production routes.
