---
name: axum
description: "Production Rust Axum 0.8 HTTP service engineering covering `Arc<AppState>` extractors, `tower::ServiceBuilder` body/timeout/concurrency middleware, `IntoResponse` errors, and graceful drain."
license: MIT
metadata:
  category: "Rust Web Frameworks"
  version: "2.4.0"
---

# Axum

Production Rust Axum 0.8 HTTP service engineering covering `Arc<AppState>` extractors, `tower::ServiceBuilder` body/timeout/concurrency middleware, `IntoResponse` errors, and graceful drain.

## When to Use

Apply this skill when working on tasks involving:

- Structuring Axum 0.8 routers with typed `State<Arc<AppState>>`, `Path`, and `Json` extractors
- Composing `tower::ServiceBuilder` middleware stacks with `RequestBodyLimitLayer`, `TimeoutLayer`, and `ConcurrencyLimitLayer`
- Mapping domain errors cleanly to HTTP status codes and JSON payloads using custom `IntoResponse` implementations
- Configuring graceful HTTP server draining with `axum::serve(...).with_graceful_shutdown(...)` and OS signals
- Preventing extractor ordering compile errors and blocking I/O on Tokio worker threads inside Axum handlers
- Testing Axum routers deterministically in-memory using `tower::ServiceExt::oneshot` without binding TCP ports

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), immediately run the bundled `check-axum.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/axum/scripts/check-axum.mjs --json || node .claude/skills/axum/scripts/check-axum.mjs --json || node .cursor/skills/axum/scripts/check-axum.mjs --json
```

*(Automatically resolves whether the skill is installed at `.agents/skills/axum/scripts/check-axum.mjs`, `.claude/skills/axum/scripts/check-axum.mjs`, or `.cursor/skills/axum/scripts/check-axum.mjs`.)*

## Architecture & Implementation Rules

### 1. Extractor Ordering, Shared Arc State & Tower Resilience Layers
- Place body-consuming extractors (`Json<T>`, `Bytes`, `String`) strictly last in handler parameter lists and share immutable service dependencies via `State<Arc<AppState>>`.
- Disable default unbounded body growth and stack `RequestBodyLimitLayer`, `TimeoutLayer`, and `ConcurrencyLimitLayer` via `tower::ServiceBuilder` so limits apply outer-to-inner predictably.
- Attach `HandleErrorLayer` when wrapping fallible Tower layers (`TimeoutLayer`, `LoadShedLayer`) so Tower box errors translate into clean `408`/`503` JSON responses rather than panics.
- Keep every Axum handler non-blocking: offload synchronous CPU work (Argon2 hashing, image decode, heavy compression) onto `tokio::task::spawn_blocking`.

### 2. Structured IntoResponse Errors, Strict Path Syntax & Graceful Shutdown
- Define a single `ApiError` enum implementing `axum::response::IntoResponse` that logs internal diagnostics via `tracing::error!` while returning redacted client-safe JSON error payloads.
- Use Axum 0.8 `{param}` path capture syntax (e.g., `/v1/items/{id}`) and validate domain bounds before dispatching repository calls.
- Run production listeners with `axum::serve(listener, router).with_graceful_shutdown(shutdown_signal())` listening for `SIGINT` and Unix `SIGTERM` so active requests complete before exit.
- Keep `AppState` fields cheap to clone (`Arc<...>` or connection pool handles like `PgPool`) and avoid coarse `Mutex` locks across `.await` points inside handlers.

### 3. Reference Pattern (`src/http/axum_router.rs`)

```rust
use std::sync::Arc;
use std::time::Duration;
use axum::extract::{DefaultBodyLimit, Path, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};
use serde::{Deserialize, Serialize};
use tower::ServiceBuilder;
use tower_http::limit::RequestBodyLimitLayer;
use tower_http::timeout::TimeoutLayer;

#[derive(Clone)]
pub struct AppState { pub service_name: Arc<str>, pub max_items: usize }

#[derive(Deserialize)]
pub struct CreateJobRequest { pub topic: String, pub payload_size: usize }

#[derive(Serialize)]
pub struct JobAccepted { pub job_id: String, pub service: String }

pub enum ApiError {
    BadRequest(&'static str),
    NotFound(String),
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        let (status, code, detail) = match self {
            Self::BadRequest(msg) => (StatusCode::BAD_REQUEST, "bad_request", msg.to_owned()),
            Self::NotFound(id) => (StatusCode::NOT_FOUND, "not_found", format!("item {id} missing")),
        };
        (status, Json(serde_json::json!({ "code": code, "detail": detail }))).into_response()
    }
}

async fn healthz() -> StatusCode { StatusCode::OK }

async fn get_item(Path(id): Path<String>) -> Result<Json<serde_json::Value>, ApiError> {
    if id.len() < 4 { return Err(ApiError::NotFound(id)); }
    Ok(Json(serde_json::json!({ "id": id, "status": "ready" })))
}

async fn create_job(
    State(state): State<Arc<AppState>>,
    Json(req): Json<CreateJobRequest>,
) -> Result<(StatusCode, Json<JobAccepted>), ApiError> {
    if req.topic.trim().is_empty() || req.payload_size == 0 || req.payload_size > state.max_items {
        return Err(ApiError::BadRequest("invalid topic or payload_size"));
    }
    let job = JobAccepted { job_id: format!("job_{}", req.topic.trim()), service: state.service_name.to_string() };
    Ok((StatusCode::ACCEPTED, Json(job)))
}

pub fn build_router(state: Arc<AppState>) -> Router {
    let api_layers = ServiceBuilder::new()
        .layer(TimeoutLayer::new(Duration::from_secs(10)))
        .layer(RequestBodyLimitLayer::new(64 * 1024));
    let api = Router::new()
        .route("/v1/items/{id}", get(get_item))
        .route("/v1/jobs", post(create_job))
        .layer(DefaultBodyLimit::disable())
        .layer(api_layers)
        .with_state(state);
    Router::new().route("/healthz", get(healthz)).merge(api)
}

pub async fn serve_until_shutdown(listener: tokio::net::TcpListener, router: Router) -> std::io::Result<()> {
    axum::serve(listener, router).with_graceful_shutdown(async { let _ = tokio::signal::ctrl_c().await; }).await
}
```

## Axum Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Axum modules, use the bundled read-only workspace inspector to inspect `Cargo.toml`, `Cargo.lock`, `rust-toolchain.toml`, target `*.rs` files, and Axum architectural gates (`intoResponseErrorAndExtractorOrdering`, `serviceBuilderTimeoutAndBodyLimitLayers`, `healthzBypassAndGracefulShutdown`, `noLegacyColonPathParamInAxum08Hygiene`) before modifying files:

```console
node .agents/skills/axum/scripts/check-axum.mjs --json
```

*(If loaded from `.cursor/skills/axum` or `.claude/skills/axum`, run the corresponding `scripts/check-axum.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`axumTowerCargoReady`, `targetFilesFound`, `intoResponseErrorAndExtractorOrdering`, `serviceBuilderTimeoutAndBodyLimitLayers`, `healthzBypassAndGracefulShutdown`, `noLegacyColonPathParamInAxum08Hygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `axumTowerCargoReady`, `targetFilesFound`, `intoResponseErrorAndExtractorOrdering`, `serviceBuilderTimeoutAndBodyLimitLayers`, `healthzBypassAndGracefulShutdown`, or `noLegacyColonPathParamInAxum08Hygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Axum manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect `Cargo.toml` Axum/Tower crate versions, router middleware layering order, and `IntoResponse` error mappings before adding endpoints. Run `node .agents/skills/axum/scripts/check-axum.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/axum/scripts/check-axum.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
