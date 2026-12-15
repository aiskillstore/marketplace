# Agent operation reference

Run these through the bundled script as described in [SKILL.md](../SKILL.md). Uppercase words represent literal argument values supplied separately. Put global options before the operation. Choose an explicit stack key for stack-specific work.

| User intent | Arguments |
|---|---|
| Inspect a project | `list` |
| Preview saved work | `--stack KEY resume` |
| Start tracking | `init GOAL DONE NEXT` |
| Start an independent stack | `--stack KEY new GOAL DONE NEXT` |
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
| Generate a private standalone project summary | `dashboard` |
| Read an optional project instruction block | `instructions CLIENT` with `codex`, `claude`, `antigravity` or `copilot` |

For `boot`, `hook-config`, `storage`, `backup` and service controls see [the runtime guide](runtime.md).

One conversation can control one stack per project. Switching requires authorization to release the old stack before acquiring a different one. Never release as part of a preview. For CALL check the parent's saved next step first. For RETURN verify the restored parent and report the finding separately from the parent's decision.

Files must be regular, non-symlink paths relative to the project. Keep private metadata out of the catalog. For registration use optional --type, --dependencies, --changes and --source ID@VERSION to preserve provenance. Use a new path and ID for changed content. A matching hash verifies bytes only.
