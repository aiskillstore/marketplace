# Tokio — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] All background work is owned by a `JoinSet` or `TaskTracker` with zero detached `detached-task` leaks.
- [ ] Concurrency is bounded via `Arc<Semaphore>` permits acquired before spawning and bounded `mpsc::channel` capacities.
- [ ] Zero `std::sync::Mutex` guards cross `.await` points and blocking CPU/disk operations run inside `spawn_blocking`.

## 2. Runtime & Reliability Verification

- [ ] `#[tokio::test(start_paused = true)]` tests verify per-item timeout accounting and bounded drain cutoff.
- [ ] Cancelling the `CancellationToken` stops intake immediately, drains in-flight tasks, and aborts stragglers cleanly after `drain_timeout`.
- [ ] Load tests under slow downstream handlers hold steady RSS memory with in-flight tasks never exceeding `max_in_flight`.
