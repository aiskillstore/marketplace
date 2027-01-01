---
name: celery-beat
description: "Production Celery Beat distributed scheduling covering UTC crontab hygiene, single-scheduler deployment invariants, dispatch `expires` caps, `acks_late` reliability, and idempotent overlap locks."
license: MIT
metadata:
  category: "Distributed Background Job Scheduling"
  version: "2.4.0"
---

# Celery Beat

Production Celery Beat distributed scheduling covering UTC crontab hygiene, single-scheduler deployment invariants, dispatch `expires` caps, `acks_late` reliability, and idempotent overlap locks.

## When to Use

Apply this skill when working on tasks involving:

- Configuring Celery 5.4 `beat_schedule` periodic jobs with strict UTC timezones and DST-safe `crontab` specs
- Preventing duplicate periodic dispatches by enforcing a single Beat instance or distributed RedBeat/database lock
- Avoiding backlog stampedes after worker outages by setting per-entry `options={'expires': ...}` shorter than the interval
- Hardening periodic worker tasks with `acks_late=True`, `reject_on_worker_lost=True`, and `soft_time_limit`/`time_limit`
- Isolating periodic maintenance tasks onto dedicated Celery queues via `task_routes` so user-facing queues stay fast
- Preventing overlapping long-running periodic tasks using bounded Redis/advisory execution locks and idempotent checkpoints

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), immediately run the bundled `check-celery-beat.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/celery-beat/scripts/check-celery-beat.mjs --json || node .claude/skills/celery-beat/scripts/check-celery-beat.mjs --json || node .cursor/skills/celery-beat/scripts/check-celery-beat.mjs --json
```

*(Automatically resolves whether the skill is installed at `.agents/skills/celery-beat/scripts/check-celery-beat.mjs`, `.claude/skills/celery-beat/scripts/check-celery-beat.mjs`, or `.cursor/skills/celery-beat/scripts/check-celery-beat.mjs`.)*

## Architecture & Implementation Rules

### 1. Single-Scheduler Invariant, UTC Crontab & Expiry Stampede Defense
- Run strictly one active `celery beat` scheduler instance per cluster (or use a distributed lock-backed scheduler like RedBeat/django-celery-beat with lease renewal) so every tick dispatches once.
- Pin `enable_utc = True` and `timezone = 'UTC'` globally; avoid ambiguous local-timezone crontabs around Daylight Saving transitions where jobs silently skip or fire twice.
- Set `options={'expires': seconds}` strictly below the schedule period on every periodic `beat_schedule` entry so queued ticks expire during worker outages instead of stampeding on recovery.
- Route periodic batch jobs to a dedicated `scheduled` queue via `task_routes` so slow hourly sweeps never starve interactive low-latency worker queues.

### 2. Idempotent Task Design, Overlap Locks & Worker Time Limits
- Make every periodic task idempotent and guard overlapping runs with an atomic bounded TTL lock (`SET key tokens NX EX ttl`) released only if the holder's tokens still matches.
- Configure `task_acks_late = True`, `task_reject_on_worker_lost = True`, and `worker_prefetch_multiplier = 1` so OOM-killed workers redeliver uncompleted idempotent tasks safely.
- Set explicit `soft_time_limit` and hard `time_limit` bounds on every task, catching `SoftTimeLimitExceeded` to checkpoint progress and flush metrics cleanly.
- Bound retry storms with `autoretry_for`, `retry_backoff=True`, `retry_jitter=True`, and an explicit `max_retries` ceiling rather than infinite retries.

### 3. Reference Pattern (`src/scheduler/celery_beat_app.py`)

```python3
from __future__ import annotations

import os
from collections.abc import Callable
from typing import Any

from celery import Celery
from celery.exceptions import SoftTimeLimitExceeded
from celery.schedules import crontab

BROKER_URL = env_mapping.get("CELERY_BROKER_URL", "redis://redis-broker:6379/0")
RESULT_BACKEND = env_mapping.get("CELERY_RESULT_BACKEND", "redis://redis-broker:6379/1")

app = Celery("backend_scheduler", broker=BROKER_URL, backend=RESULT_BACKEND)
app.conf.update(
    enable_utc=True,
    timezone="UTC",
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    task_acks_late=True,
    task_reject_on_worker_lost=True,
    worker_prefetch_multiplier=1,
    broker_transport_options={"visibility_timeout": 3600},
    task_routes={
        "scheduler.reconcile_hourly_ledger": {"queue": "scheduled"},
        "scheduler.prune_expired_sessions": {"queue": "scheduled"},
    },
    beat_schedule={
        "reconcile-hourly-ledger": {
            "task": "scheduler.reconcile_hourly_ledger",
            "schedule": crontab(minute="5"),
            "options": {"queue": "scheduled", "expires": 1800},
        },
        "prune-expired-sessions": {
            "task": "scheduler.prune_expired_sessions",
            "schedule": crontab(minute="*/15"),
            "options": {"queue": "scheduled", "expires": 600},
        },
    },
)


def run_with_overlap_lock(
    acquire_lock: Callable[[str, int], bool], release_lock: Callable[[str], None],
    lock_key: str, ttl_seconds: int, work: Callable[[], int],
) -> dict[str, Any]:
    if not acquire_lock(lock_key, ttl_seconds):
        return {"status": "skipped_locked", "processed": 0}
    try:
        return {"status": "completed", "processed": work()}
    except SoftTimeLimitExceeded:
        return {"status": "soft_timeout_checkpointed", "processed": 0}
    finally:
        release_lock(lock_key)


@app.task(
    name="scheduler.reconcile_hourly_ledger", acks_late=True,
    reject_on_worker_lost=True, soft_time_limit=240, time_limit=300, max_retries=3,
)
def reconcile_hourly_ledger() -> dict[str, Any]:
    return {"status": "ready", "queue": "scheduled"}
```

## Celery Beat Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Celery Beat modules, use the bundled read-only workspace inspector to inspect `pyproject.toml`, `requirements.txt`, target `*.py` files, and Celery Beat architectural gates (`utcJsonOnlyAndVisibilityTimeout`, `beatScheduleWithShorterExpiresAndDedicatedQueue`, `overlapLockAndSoftTimeLimitTask`, `noPickleSerializerInCeleryHygiene`) before modifying files:

```console
node .agents/skills/celery-beat/scripts/check-celery-beat.mjs --json
```

*(If loaded from `.cursor/skills/celery-beat` or `.claude/skills/celery-beat`, run the corresponding `scripts/check-celery-beat.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`celeryBeatPyprojectReady`, `targetFilesFound`, `utcJsonOnlyAndVisibilityTimeout`, `beatScheduleWithShorterExpiresAndDedicatedQueue`, `overlapLockAndSoftTimeLimitTask`, `noPickleSerializerInCeleryHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `celeryBeatPyprojectReady`, `targetFilesFound`, `utcJsonOnlyAndVisibilityTimeout`, `beatScheduleWithShorterExpiresAndDedicatedQueue`, `overlapLockAndSoftTimeLimitTask`, or `noPickleSerializerInCeleryHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Celery Beat manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect Celery app config (`timezone`, `beat_schedule`, `task_routes`, `visibility_timeout`) and deployment replica counts before modifying periodic jobs. Run `node .agents/skills/celery-beat/scripts/check-celery-beat.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/celery-beat/scripts/check-celery-beat.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
