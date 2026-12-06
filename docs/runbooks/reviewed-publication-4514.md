# Publish the three reviewed parts of #4514

This manual route applies only to [#4514](https://github.com/aiskillstore/marketplace/pull/4514), merge `05177624aa338cce3cb1969bbec9bd7c7b524c67`. The 144 roots were **new**, not updates. The receiver verifies the complete 294-file add-only diff, both merge parents, the Git trees at submission, merge and current main, and the exact prospective push. For the selected roots it runs the existing full-file, content, tree, hold and live distribution checks. It refuses any existing destination or drift outside the exact prior parts. It does not change the 64-Skill limit, schedule parts automatically or authorize another oversized PR.

Use **Publish approved Skill batch**, `main`, `pr_numbers=4514`. Dispatch **one** row only, after the previous row is verified. Merging the tooling itself is not a dispatch.

| `reviewed_part` | Skills | `batch_id` / original action key |
|---|---:|---|
| 1 | 64 | `5cf2702e688056b105e2870ef13e0d6011fb7b1987c59b9e4a2db2114150460d` |
| 2 | 64 | `24c6ce38f0c39d82c9ef0782aa55057189d10b3d729655d140e03a9a1dae86fe` |
| 3 | 16 | `64e02c5cb17ea477881b56cad74c652a2b54ad616259276374817ecd2f2b35a1` |

The key is SHA-256 of `submission-pr-4514-<head>-<merge>-part-<part>`. Each part takes the next 64 approved `pending` roots in bytewise path order (16 in the last part). Do not supply slugs or reuse the original whole-PR batch ID.

**Acceptance:** Save the publisher run URL and its exact push SHA. On the **Sync to Supabase (Incremental)** push run for that SHA, wait for the **whole run** to succeed. Check `Read back reviewed part from the provider` for 64, 64 or 16 `approvedActive` and `exactArtifacts`, and compare the `synced-slugs` artifact with the selected roots. The next publisher verifies the prior outbox, owner, commit, sync run and digest-checked artifact before claiming a new part. Parts 1 and 2 do not close the parent submission. Part 3 rechecks the first 128 provider rows and artifacts at their respective push SHAs, then its own 16. Only then may sync send the 144-slug `published` callback. Require `Verify complete reviewed submission callback` to confirm the parent's persisted status, publication timestamp and exact slug set.

**If the outcome is unknown:** Do not rerun, dispatch a replacement, move files by hand or use manual slug sync. Read `git/matching-refs/tags/agentcrew-dispatch-outbox/publication/<batch_id>/` and all `commits/<merge>/statuses` pages in the repository API. The `agentcrew/publication/<batch_id>` and `agentcrew/publication-attempt/<batch_id>/<attempt>` statuses identify the owner; a successful attempt records the push SHA. Reconcile that owner and the push sync at that SHA. A missing/ambiguous receipt, expired artifact, partial write, rejected preflight or callback mismatch requires inspection; this runbook does not authorize deleting evidence or replaying the action. No part can repair or release a different submission.
