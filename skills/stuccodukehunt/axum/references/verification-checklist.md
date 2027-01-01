# Axum — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Handlers place body-consuming extractors (`Json<T>`, `Bytes`) last and access dependencies through `State<Arc<AppState>>`.
- [ ] API routes stack `TimeoutLayer` and `RequestBodyLimitLayer` via `tower::ServiceBuilder` with explicit byte and duration caps.
- [ ] Domain errors map cleanly through a centralized `IntoResponse` enum emitting safe JSON error codes without raw internal traces.
- [ ] Route paths use Axum 0.8 `{param}` capture syntax and `/healthz` sits outside heavy API middleware layers.
- [ ] Server entry point uses `axum::serve(...).with_graceful_shutdown(...)` bound to OS termination signals.

## 2. Runtime & Reliability Verification

- [ ] `tower::ServiceExt::oneshot` tests assert `200`, `202`, `400`, `404`, and `413` responses across nominal and oversize payloads.
- [ ] Slow mock handlers exceeding `TimeoutLayer` abort cleanly with HTTP `408` without leaking worker tasks.
- [ ] Sending `SIGINT`/`SIGTERM` stops accepting new connections and finishes active responses before returning from `serve_until_shutdown`.
