# Django — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] All multi-step DB mutations run inside `transaction.atomic()` with `select_for_update(of=('self',))` row locks.
- [ ] External task enqueues and notifications are registered inside `transaction.on_commit()` rather than inline within transactions.
- [ ] Counter and balance increments use database `F()` expressions paired with `update_fields=[...]` on partial saves.
- [ ] List and detail QuerySets apply `select_related`/`prefetch_related` with `assertNumQueries` regression tests.
- [ ] Idempotency keys are backed by PostgreSQL `UniqueConstraint` and handled via nested savepoint `IntegrityError` guards.

## 2. Runtime & Reliability Verification

- [ ] `python manage.py check --deploy` and `makemigrations --check --dry-run` pass cleanly in CI.
- [ ] Concurrent settlement calls with the same `payment_ref` apply the payment exactly once (`applied=True`, then `applied=False`).
- [ ] Raising an exception before commit suppresses `publish_receipt` completely because `transaction.on_commit` callbacks do not run on rollback.
