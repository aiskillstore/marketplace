# Next.js — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] All dynamic `params` and `searchParams` are awaited as promises and validated before issuing backend fetches.
- [ ] Cacheable server fetches declare explicit `next: { revalidate, tags }` options, while private user requests opt out cleanly.
- [ ] Route segments provide `generateMetadata`, `notFound()` handling for missing records, and scoped `error.tsx` boundaries.

## 2. Runtime & Reliability Verification

- [ ] `next build` completes with zero TypeScript, lint, or accidental client-bundle server-module import errors.
- [ ] Invalid category slugs return real HTTP `404` status codes while valid routes stream product lists cleanly inside `<Suspense>`.
- [ ] Triggering `revalidateTag` on a category key refreshes updated catalog data without full-site rebuilds.
