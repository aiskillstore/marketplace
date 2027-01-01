# Python — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Target runtime is pinned to Python 3.12+ with `from __future__ import annotations` and strict static type checks clean.
- [ ] Concurrent I/O uses `asyncio.TaskGroup` with an explicit `asyncio.Semaphore` ceiling and `asyncio.timeout` per external call.
- [ ] `asyncio.CancelledError` is explicitly re-raised in every exception handler and never caught inside retry loops.
- [ ] Domain value objects use `@dataclass(frozen=True, slots=True)` with `__post_init__` boundary invariant checks.
- [ ] Dependency abstractions use `typing.Protocol` with `collections.abc` input parameter types instead of concrete mutable containers.

## 2. Runtime & Reliability Verification

- [ ] Test suite passes under `python -W error` and `PYTHONASYNCIODEBUG=1` with zero unawaited-coroutine or deprecation warnings.
- [ ] Simulated transient `TimeoutError` retries up to `max_attempts` with bounded backoff and returns deterministic `JobOutcome` records.
- [ ] Cancelling the outer `run_batch` coroutine cancels all active worker tasks promptly without dangling background coroutines.
