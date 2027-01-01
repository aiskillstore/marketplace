# Tokio — Detailed Architecture Guide (Rust / Tokio Structured Concurrency (`JoinSet`, `Semaphore` & `CancellationToken`))

## 1. Structured Task Ownership, Bounded Backpressure & Cancellation Safety

- Track spawned background tasks inside `tokio::task::JoinSet` (or `TaskTracker`) instead of fire-and-forget `detached-task`, so panics, cancellations, and shutdown drains remain deterministic.
- Apply explicit backpressure using bounded `tokio::sync::mpsc::channel(cap)` and `Arc<Semaphore>::acquire_owned()` permits before spawning work so memory never grows unbounded under load spikes.
- Use `CancellationToken` with `tokio::select! { biased; _ = cancel.cancelled() => ... }` and audit every `select!` arm for cancellation safety so partial reads or dropped permits never corrupt state.
- Acquire semaphore permits *before* calling `join_set.spawn(...)` and move the `OwnedSemaphorePermit` into the task so the task queue itself cannot accumulate millions of pending futures.
- Apply `tokio::time::timeout` around every outbound RPC, lock acquisition, and shutdown drain phase so unresponsive peers cannot stall graceful termination.

## 2. Executor Hygiene, Lock Discipline & Ordered Graceful Teardown

- Never block Tokio worker threads with synchronous I/O, heavy compression, or long CPU loops; offload blocking work to `tokio::task::spawn_blocking` or a dedicated Rayon pool.
- Never hold a `std::sync::Mutex` guard across an `.await` point; prefer short synchronous critical sections with `parking_lot`/`std::sync::Mutex`, and reserve `tokio::sync::Mutex` strictly for async I/O resources.
- On `SIGTERM` / `ctrl_c`, stop accepting new work first, broadcast cancellation, drain active `JoinSet` tasks within a hard grace deadline, and call `join_set.abort_all()` only after the deadline expires.
- Instrument spawned tasks with `tracing::Instrument` spans (`fut.instrument(span)`) so structured logs retain correlation IDs across async poll boundaries.
- Verify multi-threaded shutdown races and timeout paths with `#[tokio::test(start_paused = true)]` using Tokio's virtual clock for deterministic, sub-millisecond test execution.
