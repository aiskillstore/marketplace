# JavaScript — Detailed Architecture Guide (ECMAScript 2025 / Native ESM, `AbortSignal.any`, Async Generators & Structured Cloning)

## 1. Cancellation-First Async Control Flow & Bounded Concurrency

- Accept an optional `AbortSignal` on every async helper and compose caller cancellation with per-request deadlines using `AbortSignal.any([callerSignal, AbortSignal.timeout(ms)])`.
- Avoid unbounded `Promise.all(items.map(...))` fan-outs over external I/O; enforce an explicit concurrency ceiling or stream chunks lazily through `async function*` generators.
- Always clear retry timers in `finally` blocks and unregister abort listeners so cancelled operations never pin closures or keep event loops alive.
- Preserve low-level transport and parser errors using standard `new Error(message, { cause })` chaining instead of flattening errors into opaque strings.
- Use `Object.hasOwn(obj, key)` and `Map`/`Set` for dynamic key lookups to prevent prototype-pollution bugs on untrusted JSON payloads.

## 2. Native ESM Hygiene, Immutable Boundaries & Explicit Coercion

- Author pure ES Modules (`"type": "module"`) with explicit file extensions on relative imports and zero hidden side effects at module evaluation time.
- Clone cached or exported mutable snapshots with `structuredClone()` so downstream callers cannot corrupt internal module state by mutating returned objects.
- Reject implicit type coercion: use strict equality (`===`), `Number.isFinite()` checks on numeric inputs, and `URL` / `URLSearchParams` instead of ad-hoc string concatenation.
- Avoid mutating global prototypes (`Array.prototype`, `Object.prototype`) or relying on ambient globals so modules run identically across browsers, Node.js, Deno, and edge runtimes.
- Validate external JSON payloads at ingress boundaries before passing values into core business calculations.
