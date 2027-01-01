# Celery Beat — Detailed Architecture Guide (Python / Celery 5.4 Beat, Single-Scheduler Locks, UTC Crontab & Idempotent Tasks)

## 1. Single-Scheduler Invariant, UTC Crontab & Expiry Stampede Defense

- Run strictly one active `celery beat` scheduler instance per cluster (or use a distributed lock-backed scheduler like RedBeat/django-celery-beat with lease renewal) so every tick dispatches once.
- Pin `enable_utc = True` and `timezone = 'UTC'` globally; avoid ambiguous local-timezone crontabs around Daylight Saving transitions where jobs silently skip or fire twice.
- Set `options={'expires': seconds}` strictly below the schedule period on every periodic `beat_schedule` entry so queued ticks expire during worker outages instead of stampeding on recovery.
- Route periodic batch jobs to a dedicated `scheduled` queue via `task_routes` so slow hourly sweeps never starve interactive low-latency worker queues.
- Store Beat's schedule state outside ephemeral container filesystems (e.g., Redis RedBeat or PostgreSQL) rather than a local `celerybeat-schedule.db` shelve file that resets on every pod restart.
- Avoid passing large ORM objects or binary blobs in `beat_schedule` `args`/`kwargs`; pass compact IDs or date-window specifiers and force JSON serialization (`task_serializer='json'`).
- Alert on both missed heartbeat ticks and growing `scheduled` queue depth so a stalled Beat pod surfaces within two schedule periods.

## 2. Idempotent Task Design, Overlap Locks & Worker Time Limits

- Make every periodic task idempotent and guard overlapping runs with an atomic bounded TTL lock (`SET key token NX EX ttl`) released only if the holder's token still matches.
- Configure `task_acks_late = True`, `task_reject_on_worker_lost = True`, and `worker_prefetch_multiplier = 1` so OOM-killed workers redeliver uncompleted idempotent tasks safely.
- Set explicit `soft_time_limit` and hard `time_limit` bounds on every task, catching `SoftTimeLimitExceeded` to checkpoint progress and flush metrics cleanly.
- Bound retry storms with `autoretry_for`, `retry_backoff=True`, `retry_jitter=True`, and an explicit `max_retries` ceiling rather than infinite retries.
- Never rely on `task_acks_late = True` for non-idempotent side effects (charging cards, sending unguarded emails) without an external deduplication ledger key.
- Configure `broker_transport_options={'visibility_timeout': ...}` strictly greater than the longest task `time_limit` on Redis/SQS brokers to prevent premature phantom redelivery.
- Validate Beat schedules in CI by importing the Celery app module under `python -W error` and asserting every entry defines `task`, `schedule`, `options.expires`, and a routed queue.
