# React — Detailed Architecture Guide (React 19 / TypeScript, Concurrent Transitions, Reducer State & Abortable Effects)

## 1. Concurrent Rendering Discipline & Pure State Modeling

- Keep render paths strictly pure and derive filtered, sorted, or aggregated views inline or through `useDeferredValue` rather than mirroring props into redundant `useState` synchronized via `useEffect`.
- Wrap non-urgent UI updates such as facet filtering and tab transitions in `startTransition` so text inputs stay immediately responsive under heavy subtree reconciliation.
- Model multi-step interactive flows with a discriminated union reducer (`useReducer`) so impossible combinations like simultaneous `loading` and `error` banners are unrepresentable.
- Pass `ref` directly as a standard prop in React 19 components instead of wrapping leaf inputs in legacy `forwardRef` boilerplate.
- Use stable domain identifiers for list `key` props and never key mutable or reorderable items by array index.

## 2. Abort-Safe Effects, Error Boundaries & Accessible Semantics

- Bind every asynchronous fetch or subscription inside `useEffect` to an `AbortController` and abort in the cleanup callback so out-of-order responses never overwrite newer UI state.
- Generate deterministic label-to-control bindings with `useId()` and expose pending concurrent updates through `aria-busy` and polite `aria-live` status regions.
- Isolate recoverable widget subtrees inside dedicated error boundaries paired with `<Suspense>` fallbacks so localized data failures never blank the full application shell.
- Verify every interactive component under `<StrictMode>` during development to confirm effects cleanly mount, tear down, and remount without duplicate listeners or leaked timers.
- Profile real commit durations with React DevTools Profiler before adding manual memoization, keeping render trees flat and modular.
