# JavaScript — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] `package.json` declares `"type": "module"` and relative ESM imports include explicit extensions.
- [ ] Every async network utility enforces bounded concurrency, explicit request timeouts, and caller `AbortSignal` composition.
- [ ] Dynamic dictionaries use `Map` or `Object.hasOwn` with zero prototype mutations or loose `==` comparisons.

## 2. Runtime & Reliability Verification

- [ ] Aborting a caller `AbortController` mid-batch halts subsequent iterations immediately without unhandled promise rejections.
- [ ] Mutating a yielded object returned from cached URLs does not alter subsequent reads for the same URL.
- [ ] Network faults and non-2xx HTTP responses throw structured `Error` instances preserving original `{ cause }` metadata.
