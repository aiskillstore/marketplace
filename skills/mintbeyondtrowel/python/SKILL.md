---
name: python
description: "Production Python 3.12+ backend architecture covering structured `asyncio.TaskGroup` concurrency, `asyncio.timeout` deadlines, structural `Protocol` contracts, and exception-group resilience."
license: MIT
metadata:
  category: "Python Backend Engineering"
  version: "2.4.0"
---

# Python

Production Python 3.12+ backend architecture covering structured `asyncio.TaskGroup` concurrency, `asyncio.timeout` deadlines, structural `Protocol` contracts, and exception-group resilience.

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), run the bundled `check-python.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/python/scripts/check-python.mjs --json || node "$HOME/.agents/skills/python/scripts/check-python.mjs" --json || node "%USERPROFILE%/.agents/skills/python/scripts/check-python.mjs" --json || node .claude/skills/python/scripts/check-python.mjs --json || node .cursor/skills/python/scripts/check-python.mjs --json
```

*(Resolves both project-local installs at `.agents/skills/python/scripts/check-python.mjs`, `.claude/skills/python/scripts/check-python.mjs`, `.cursor/skills/python/scripts/check-python.mjs` and global `-g` installs at `~/.agents/skills/python/`.)*

## When to Use

Apply this skill when working on tasks involving:

- Writing strongly typed Python 3.12+ services using `Protocol`, `@dataclass(frozen=True, slots=True)`, and `mypy --strict`
- Replacing ad-hoc `asyncio.gather` calls with structured `asyncio.TaskGroup` lifecycles and semaphore throttling
- Enforcing per-operation deadlines with `asyncio.timeout` while preserving `asyncio.CancelledError` propagation
- Designing retryable async I/O clients with capped exponential backoff and explicit transient-error allowlists
- Eliminating mutable default arguments, bare `except Exception` swallows, and leaked async client sessions
- Handling `ExceptionGroup` failures cleanly with `except*` and structured failure summaries

## Architecture & Implementation Rules

### 1. Structured Asyncio Concurrency, Timeouts & Cancellation Hygiene
- Coordinate concurrent coroutines inside `async with asyncio.TaskGroup()` so sibling tasks cancel deterministically if a fatal error aborts the group.
- Bound in-flight network or database operations using `asyncio.Semaphore(limit)` and wrap each call in `async with asyncio.timeout(seconds):`.
- Never catch `asyncio.CancelledError` without re-raising it; treat cancellation as control flow rather than a retryable application failure.
- Retry only explicitly allowlisted transient errors (`TimeoutError`, `ConnectionError`) with bounded attempt counts and capped exponential backoff.

### 2. Strict Structural Typing, Slotted Value Objects & Fail-Closed Boundaries
- Model immutable domain records with `@dataclass(frozen=True, slots=True)` and validate invariants in `__post_init__` to eliminate per-instance `__dict__` overhead.
- Program against `typing.Protocol` interfaces at service boundaries so infrastructure adapters remain decoupled and testable without monkeypatching.
- Annotate all public function parameters and return types under `from __future__ import annotations` and gate CI with `mypy --strict` or `pyright`.
- Convert untrusted external payloads into validated typed records at the module boundary instead of passing nested `dict[str, Any]` across business logic.

### 3. Reference Pattern (`src/backend/async_batch_coordinator.py`)

```python3
from __future__ import annotations

import asyncio
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Protocol


class TransientUpstreamError(RuntimeError):
    '''Raised when an upstream call fails transiently and is safe to retry.'''


@dataclass(frozen=True, slots=True)
class JobRequest:
    job_id: str
    payload_bytes: int

    def __post_init__(self) -> None:
        if not self.job_id.strip():
            raise ValueError("job_id must be non-empty")
        if self.payload_bytes <= 0:
            raise ValueError("payload_bytes must be positive")


@dataclass(frozen=True, slots=True)
class JobOutcome:
    job_id: str
    ok: bool
    attempts: int
    error: str | None = None


class JobWorker(Protocol):
    async def execute(self, request: JobRequest) -> None: ...


async def _run_with_retry(
    worker: JobWorker, request: JobRequest, sem: asyncio.Semaphore, *, timeout_s: float, max_attempts: int
) -> JobOutcome:
    for attempt in range(1, max_attempts + 1):
        try:
            async with sem:
                async with asyncio.timeout(timeout_s):
                    await worker.execute(request)
            return JobOutcome(job_id=request.job_id, ok=True, attempts=attempt)
        except asyncio.CancelledError:
            raise
        except (TimeoutError, TransientUpstreamError) as exc:
            if attempt == max_attempts:
                return JobOutcome(job_id=request.job_id, ok=False, attempts=attempt, error=str(exc))
            await asyncio.sleep(min(2.0, 0.1 * (2 ** (attempt - 1))))
    return JobOutcome(job_id=request.job_id, ok=False, attempts=max_attempts, error="exhausted")


async def run_batch(
    requests: Sequence[JobRequest], worker: JobWorker, *, max_concurrency: int = 8, timeout_s: float = 5.0, max_attempts: int = 3
) -> tuple[JobOutcome, ...]:
    if max_concurrency < 1 or max_attempts < 1:
        raise ValueError("max_concurrency and max_attempts must be >= 1")
    sem = asyncio.Semaphore(max_concurrency)
    tasks: list[asyncio.Task[JobOutcome]] = []
    async with asyncio.TaskGroup() as group:
        for req in requests:
            tasks.append(group.create_task(_run_with_retry(worker, req, sem, timeout_s=timeout_s, max_attempts=max_attempts)))
    return tuple(task.result() for task in tasks)
```

## Python Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Python modules, use the bundled read-only workspace inspector to inspect `pyproject.toml`, `requirements.txt`, `uv.lock`, target `*.py` files, and Python architectural gates (`frozenSlottedDataclassesAndProtocol`, `semaphoreAndAsyncioTimeoutWithCancelledErrorReraise`, `structuredAsyncioTaskGroupFanout`, `noBareExceptSwallowingCancelledErrorHygiene`) before modifying files:

```console
node .agents/skills/python/scripts/check-python.mjs --json
```

*(If loaded from `.cursor/skills/python` or `.claude/skills/python`, run the corresponding `scripts/check-python.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`python312AsyncPyprojectReady`, `targetFilesFound`, `frozenSlottedDataclassesAndProtocol`, `semaphoreAndAsyncioTimeoutWithCancelledErrorReraise`, `structuredAsyncioTaskGroupFanout`, `noBareExceptSwallowingCancelledErrorHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `python312AsyncPyprojectReady`, `targetFilesFound`, `frozenSlottedDataclassesAndProtocol`, `semaphoreAndAsyncioTimeoutWithCancelledErrorReraise`, `structuredAsyncioTaskGroupFanout`, or `noBareExceptSwallowingCancelledErrorHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Python manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect `pyproject.toml` Python version floor, type-checker strictness (`mypy`/`pyright`), and async loop boundaries before modifying service modules. Run `node .agents/skills/python/scripts/check-python.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/python/scripts/check-python.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
