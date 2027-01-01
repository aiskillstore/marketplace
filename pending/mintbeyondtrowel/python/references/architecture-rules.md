# Python — Detailed Architecture Guide (Python 3.12+ / Strict Typing, asyncio.TaskGroup, Protocols & Cancellation Safety)

## 1. Structured Asyncio Concurrency, Timeouts & Cancellation Hygiene

- Coordinate concurrent coroutines inside `async with asyncio.TaskGroup()` so sibling tasks cancel deterministically if a fatal error aborts the group.
- Bound in-flight network or database operations using `asyncio.Semaphore(limit)` and wrap each call in `async with asyncio.timeout(seconds):`.
- Never catch `asyncio.CancelledError` without re-raising it; treat cancellation as control flow rather than a retryable application failure.
- Retry only explicitly allowlisted transient errors (`TimeoutError`, `ConnectionError`) with bounded attempt counts and capped exponential backoff.
- Keep CPU-bound parsing, compression, or cryptographic work off the event loop via `asyncio.to_thread()` or dedicated process pools so loop lag stays under 20 ms.
- Close every HTTP client pool and database driver inside `async with` context managers (`AsyncExitStack`) so file descriptors never leak during shutdown.
- Enable `PYTHONASYNCIODEBUG=1` and `python -W error` in test suites to catch unawaited coroutines, slow callbacks, and deprecation warnings early.

## 2. Strict Structural Typing, Slotted Value Objects & Fail-Closed Boundaries

- Model immutable domain records with `@dataclass(frozen=True, slots=True)` and validate invariants in `__post_init__` to eliminate per-instance `__dict__` overhead.
- Program against `typing.Protocol` interfaces at service boundaries so infrastructure adapters remain decoupled and testable without monkeypatching.
- Annotate all public function parameters and return types under `from __future__ import annotations` and gate CI with `mypy --strict` or `pyright`.
- Convert untrusted external payloads into validated typed records at the module boundary instead of passing nested `dict[str, Any]` across business logic.
- Avoid mutable defaults (`items: list[str] = []`) and prefer immutable `tuple[T, ...]` or `frozenset[T]` fields on configuration and DTO classes.
- Use `collections.abc` abstract types (`Sequence`, `Mapping`, `Iterable`) for function inputs and concrete types for return values.
- Log structured key-value context via `logging` `extra` dicts or `structlog` rather than interpolating untrusted user payloads directly into format strings.
