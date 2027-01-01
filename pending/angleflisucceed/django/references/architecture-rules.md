# Django — Detailed Architecture Guide (Django 5.1 / QuerySet N+1 Prevention, select_for_update, transaction.on_commit & Migrations)

## 1. Atomic Locking, F() Expressions & transaction.on_commit Hygiene

- Wrap multi-row state mutations in `with transaction.atomic():` and acquire deterministic row locks with `.select_for_update(of=('self',))` ordered by primary key to prevent deadlocks.
- Use database-side `F()` expressions (`amount_paid=F('amount_paid') + delta`) for counters and balances instead of Python read-modify-write arithmetic.
- Schedule every external side effect (Celery task enqueue, webhook push, cache invalidation) exclusively inside `transaction.on_commit(lambda: ...)` so workers never read uncommitted or rolled-back rows.
- Back every business uniqueness and non-negative balance invariant with explicit PostgreSQL `models.UniqueConstraint` and `models.CheckConstraint` definitions rather than relying solely on `full_clean()`.
- Catch `IntegrityError` inside nested `with transaction.atomic():` savepoints whenever handling idempotent race inserts so the outer database transaction remains usable.
- Avoid hidden Django model signals (`post_save`, `m2m_changed`) for critical financial or external workflows; call explicit typed service functions instead.
- Configure `CONN_MAX_AGE` (or `CONN_HEALTH_CHECKS = True`) paired with PgBouncer transaction pooling and explicit PostgreSQL `statement_timeout` options.

## 2. N+1 Query Prevention, Safe Migrations & Settings Hardening

- Chain `select_related(...)` for ForeignKey/OneToOne joins and `prefetch_related(Prefetch(...))` for reverse/M2M relations on every list QuerySet, asserting bounded query counts via `self.assertNumQueries(n)`.
- Restrict wide tables in read endpoints with `.only(...)` or `.values(...)` and iterate large batch backfills via `.iterator(chunk_size=1000)` to cap worker RSS.
- Ship schema changes via expand-and-contract migrations: add nullable columns first, backfill in bounded batches, build indexes concurrently (`atomic = False`), then tighten constraints.
- Enforce `DEBUG = False`, explicit `ALLOWED_HOSTS`, `SECURE_PROXY_SSL_HEADER`, `CSRF_COOKIE_SECURE = True`, and `SESSION_COOKIE_HTTPONLY = True` in production settings.
- Use `Model.objects.bulk_create(..., batch_size=500, ignore_conflicts=...)` and `bulk_update` for batch ingestion instead of issuing per-row `.save()` loops.
- Run `python manage.py check --deploy` and `python manage.py makemigrations --check --dry-run` as mandatory CI gates before every deployment.
- Pass `update_fields=[...]` on every partial `.save()` call to minimize row-lock contention and prevent overwriting concurrent column updates.
