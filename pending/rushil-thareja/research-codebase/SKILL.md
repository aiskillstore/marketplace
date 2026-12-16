---
name: research-codebase
license: MIT
metadata:
  version: "0.1.0"
description: Organize research repositories used by coding agents. Use for duplicate training scripts, scattered experiments, lost decisions, new project layouts, reproducible runs, results reports, compute budgets or GPU jobs on Slurm.
---

# Research Codebase

Help the next researcher or agent find the code behind a number, repeat the comparison and understand the decision. Work within the project's instructions, existing layout and requested scope.

## Start with one experiment

1. Read the project's agent instructions, README, package configuration and current Git status. Find the command used for one representative run. Follow it through the entry point, implementation, configuration, test, inputs and output record.
2. For cleanup or an audit, run `python3 <skill-dir>/scripts/audit_repo.py <project-dir>` if useful. Resolve the skill directory relative to this file. This read-only scan flags likely script copies, root clutter and incomplete run metadata. It skips hidden folders, data, raw outputs, sources and scratch. Check findings against imports, job scripts and Git history. A filename alone never justifies deletion.
3. For an audit, report the highest-impact gaps with paths and proposed fixes. Leave the project unchanged. For authorized edits, make the smallest change that keeps the existing run reproducible. Preserve unrelated work, pending jobs and historical results.

## Decide where a change belongs

| Situation | Action |
| --- | --- |
| Another experiment needs the same logic | Extract or reuse one importable function. Keep flags and process startup in a thin launcher. |
| A variant changes only parameters | Add a configuration value or CLI flag. Give the variant a row in the comparison. |
| Two methods genuinely differ | Keep separate implementations behind the same interface and test both on the same fixture. |
| A notebook contains reusable work | Move tested logic into the owning package. Leave exploration and plots in the notebook. |
| A script looks obsolete | Check callers, queued jobs and saved commands. Preserve its baseline until a replacement matches a fixture. |
| An output has no clear home | Keep the small record with the experiment. Put bulky artifacts in ignored storage and record a stable reference. |
| A fact exists only in chat | Verify it against code or logs. Record the evidence in the run and the consequence in the decision file. Mark missing facts unknown. |

Read [layout and code](references/layout-and-code.md) for the default tree and layering. Mirror package paths under `tests/`. Keep datasets and transient files out of version control. Clear only temporary files you created. Preserve existing public entry points or migrate their callers and docs together.

## Set up a new project or requested migration

- Pick package responsibilities and dependency direction before creating directories. For existing projects, map the roles above onto the current tree. Freeze legacy inputs only when needed, with provenance and permission to copy. Exclude secrets and private datasets.
- Adapt [the project guide](templates/CLAUDE.md), [approach](templates/approach.md) and [decision](templates/decision.md) using [the docs guide](references/docs-system.md). Include the paths in the project's own agent instructions. Keep one authoritative version of each rule.
- Merge relevant entries from `templates/gitignore` and `templates/pyproject.toml`. Replace placeholders. Use `templates/config.py`, `costs.py` and `response_cache.py` as starting points for shared configuration and clients. The experiment and launcher templates require project-specific implementation.
- Copy selected helpers from this skill into the project's `scripts/` before running generators. They locate the project via their own path. Copy `templates/mono.mplstyle` to `docs/mono.mplstyle` and install Matplotlib for PDF output.
- For optional Claude Code hooks, review and merge `templates/settings.json` only if requested. Align the guard's allowed paths, the map's root lists and interpreter paths with the project. The guard covers matched file tools only. Run the same checks directly for other clients.

## Run a comparison

Read [experiments and results](references/experiments-and-results.md) for the record schema, splits and statistics. Define the question, baseline, variants, split, metric and decision threshold. Keep test data for the final comparison. Change one factor at a time or document the design.

Before paid calls or GPU work, read [compute and cost](references/compute-and-cost.md). Follow the user's limits and standing authorizations. Estimate the full sweep, including smoke tests and retries. Reserve worst-case spend before dispatch for a strict cap. The sample meter checks costs after responses.

On login nodes follow [the cluster guide](references/cluster.md). Preview with `scripts/gpu_job.py`. Use the scheduler for execution on allocated workers. Confirm completion and actual usage before accepting results.

For each experiment, keep variants together under `experiments/YYYY-MM-DD-name/` with [entry.json](templates/entry.example.json), machine-readable metrics and ignored raw outputs. Record the sanitized command, commit and local changes, environment, data revision, seed, model, split, resources, runtime and cost. Cache expensive responses and checkpoint progress. Keep credentials and private data out of entries and reports.

If a result changes the approach, write a dated decision linking the evidence and update the current approach. Leave inconclusive findings labeled as such.

## Verify the handoff

Run the project's tests and relevant checks. For the full scaffold, regenerate with the project interpreter and then repeat each command with `--check`.

```bash
python3 scripts/gen_structure.py
python3 scripts/make_codebase_map.py
python3 scripts/make_results_pdf.py
```

Review changed files and generated output. Confirm the next agent can locate the implementation, test and result from the run record. Summarize the outcome, verification, unresolved gaps and actual spend. Commit or publish only when authorized.
