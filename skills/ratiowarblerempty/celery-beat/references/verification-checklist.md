# Celery Beat — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] `enable_utc=True`, `timezone='UTC'`, and JSON-only serialization (`accept_content=['json']`) are configured explicitly.
- [ ] Every `beat_schedule` entry specifies an `options.expires` value strictly shorter than its recurrence period and targets a dedicated queue.
- [ ] Production topology enforces exactly one Beat scheduler pod or a distributed lock-backed scheduler (never multi-replica uncoordinated Beat).
- [ ] Tasks declare `acks_late=True`, `reject_on_worker_lost=True`, `soft_time_limit`, `time_limit`, and bounded `max_retries`.
- [ ] Broker `visibility_timeout` exceeds maximum task `time_limit`, and long periodic jobs acquire bounded overlap locks before running.

## 2. Runtime & Reliability Verification

- [ ] Simulating concurrent execution of `run_with_overlap_lock` skips the second invocation with `status='skipped_locked'` cleanly.
- [ ] Raising `SoftTimeLimitExceeded` inside `work()` releases the overlap lock in `finally` and returns a clean checkpoint status.
- [ ] Importing the Celery Beat configuration module under `python -W error` passes with zero deprecation warnings or malformed crontab specs.
