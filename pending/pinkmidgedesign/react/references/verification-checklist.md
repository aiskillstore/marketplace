# React — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] TypeScript `strict` mode and JSX automatic runtime are enabled with zero untyped `any` props across exported components.
- [ ] Every data-fetching effect pairs `AbortController` with cleanup teardown and handles non-2xx HTTP statuses explicitly.
- [ ] All form controls use `useId()` label bindings and expose pending or error states via accessible ARIA live regions.

## 2. Runtime & Reliability Verification

- [ ] Mounting and unmounting under React `<StrictMode>` produces zero duplicate network requests, stale state overwrites, or console warnings.
- [ ] Rapid keystrokes in filtered lists remain smooth without dropping input frames during `startTransition` updates.
- [ ] Simulated API failures render localized error messaging while keeping previously loaded catalog controls usable.
