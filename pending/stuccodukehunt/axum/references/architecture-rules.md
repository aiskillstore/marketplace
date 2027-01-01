# Axum — Detailed Architecture Guide (Rust / Axum 0.8 Router, Typed State, Tower Timeout/Limit Layers & IntoResponse Errors)

## 1. Extractor Ordering, Shared Arc State & Tower Resilience Layers

- Place body-consuming extractors (`Json<T>`, `Bytes`, `String`) strictly last in handler parameter lists and share immutable service dependencies via `State<Arc<AppState>>`.
- Disable default unbounded body growth and stack `RequestBodyLimitLayer`, `TimeoutLayer`, and `ConcurrencyLimitLayer` via `tower::ServiceBuilder` so limits apply outer-to-inner predictably.
- Attach `HandleErrorLayer` when wrapping fallible Tower layers (`TimeoutLayer`, `LoadShedLayer`) so Tower box errors translate into clean `408`/`503` JSON responses rather than panics.
- Keep every Axum handler non-blocking: offload synchronous CPU work (Argon2 hashing, image decode, heavy compression) onto `tokio::task::spawn_blocking`.
- Use `Router::nest` and `Router::merge` to split large APIs into domain-owned sub-routers with per-group middleware (e.g., strict body limits on public routes, auth layers on admin routes).
- Configure `TraceLayer::new_for_http()` paired with `tower_http::request_id` so every incoming request enters a `tracing` span carrying its correlation ID.
- Verify routes with `app.oneshot(Request::builder()...)` unit tests to assert exact HTTP status codes, headers, and serialized JSON contracts in milliseconds.

## 2. Structured IntoResponse Errors, Strict Path Syntax & Graceful Shutdown

- Define a single `ApiError` enum implementing `axum::response::IntoResponse` that logs internal diagnostics via `tracing::error!` while returning redacted client-safe JSON error payloads.
- Use Axum 0.8 `{param}` path capture syntax (e.g., `/v1/items/{id}`) and validate domain bounds before dispatching repository calls.
- Run production listeners with `axum::serve(listener, router).with_graceful_shutdown(shutdown_signal())` listening for `SIGINT` and Unix `SIGTERM` so active requests complete before exit.
- Keep `AppState` fields cheap to clone (`Arc<...>` or connection pool handles like `PgPool`) and avoid coarse `Mutex` locks across `.await` points inside handlers.
- Apply `tower_http::cors::CorsLayer` with explicit allowed origins, methods, and headers — never combine `Any` origin with `allow_credentials(true)`.
- Configure `DefaultBodyLimit::disable()` only when explicitly replaced by `RequestBodyLimitLayer` so multipart/JSON routes always enforce deterministic memory ceilings.
- Expose `/healthz` outside auth and concurrency-shedding layers so orchestrator probes stay responsive even under downstream load spikes.
