# PostgreSQL Migration Safety Report

**Migration:** `<path>`
**Verdict:** <BLOCKED | SAFE TO DEPLOY NOW | REQUIRES MULTI-PHASE ROLLOUT>
**Analyzer run:** `python3 scripts/analyze_migration.py <path> --format json`

## Blocked - CRITICAL findings

<List each CRITICAL finding with rule ID, line number, lock level, and the exact rewrite required. Write "None" when empty.>

## Requires Multi-Phase Rollout

<List each change that cannot ship in one migration: column type changes, volatile defaults, drops, renames, or constraint validation. Give the numbered phases and the deployment order. Write "None" when empty.>

## Safe to Deploy Now

<List statements that passed the analyzer with zero CRITICAL findings and do not need a multi-phase plan. Include any HIGH findings that remain and why they are acceptable.>

## Rewritten Migration

```sql
<Final SQL after applying the safety transformations.>
```

## Verification

- Analyzer re-run: <zero CRITICAL | remaining findings>
- Rollback check (`up -> down -> up` on local ephemeral database): <PASS | not run: reason>
- Manual or production-like test notes: <notes>

## Residual Risk and Notes

<Version-specific caveats, procedural SQL the analyzer does not inspect, backfill timing, lock-timeout values, and anything that still needs a human decision.>
