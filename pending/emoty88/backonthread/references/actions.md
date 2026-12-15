# Agent operation reference

Run these through the bundled script as described in [SKILL.md](../SKILL.md). Uppercase words represent literal argument values supplied separately. Put global options before the operation. Choose an explicit stack key for stack-specific work.

| User intent | Arguments |
|---|---|
| Inspect a project | `list` |
| Preview saved work | `--stack KEY resume` |
| Start tracking | `init GOAL DONE NEXT` |
| Start an independent stack | `--stack KEY new GOAL DONE NEXT` |
| Complete the current task | `--stack KEY done RESULT -r REV` |
| Reopen a saved task | `--stack KEY reopen -r REV` |
| Archive a released non-main root or completed child | `--stack KEY archive -r REV` |
| Save progress | `--stack KEY checkpoint SUMMARY NEXT -r REV` |
| Enter a bounded investigation | `--stack KEY call GOAL DONE NEXT -r REV` |
| Return a finding to the parent | `--stack KEY return RESULT -r REV` |
| Leave a stack available | `--stack KEY release -r REV` |
| Take an available stack | `--stack KEY claim -r REV` |
| Transfer an occupied stack after approval | `--stack KEY handoff --confirm -r REV` |
| Record a deliverable | `--stack KEY artifact FILE -r REV` |
| Check its SHA-256 | `verify FILE` |
| Catalog a reusable file | `--stack KEY register ID FILE VERSION PURPOSE USAGE -r REV` |
| Search component IDs and purposes | `find QUERY` |
| Pin a verified component | `--stack KEY use ID -r REV` |
| Read an optional project instruction block | `instructions CLIENT` with `codex`, `claude`, `antigravity` or `copilot` |

For `boot`, `hook-config`, `storage`, `backup`, `registry` and `lookup NAME` see [the runtime guide](runtime.md).

One conversation can control one stack per project. Switching requires authorization to release the old stack before acquiring a different one. Never release as part of a preview. For CALL check the parent's saved next step first. For RETURN verify the restored parent and report the finding separately from the parent's decision.

Files must be regular, non-symlink paths relative to the project. Keep private metadata out of the catalog. For registration use optional --type, --dependencies, --changes and --source ID@VERSION to preserve provenance. Use a new path and ID for changed content. A matching hash verifies bytes only.

## Completion and recovery

Read `list` and `--stack KEY resume` before writing. Pass results, decisions, evidence and open issues together as one literal RESULT. CHECKPOINT retains control. RELEASE leaves work unfinished. RETURN goes up one level. DONE at the root releases ownership. Inside a CALL it records a completed child under a stable name derived from the stack and CALL revision, then resumes the parent without merging the result.

To reopen a child, use the returned name, for example `--stack main@2 reopen -r 4`. Use the current revision from that child's resume response. A writer on the parent invalidates older revisions. The original parent path must be current and available or controlled by this session. Reopen completed ancestors first. Reopened frames run inside the original stack. Use the returned stack key for subsequent commands. Verify both the restored path and checkpoint. Never release unrelated work or transfer another session implicitly.

Use `view REVIEW --format markdown --visibility completed` for a filtered list. The other choices are active, archived and all. HTML provides interactive filters. Keep snapshots private because they contain history from the other filters.
