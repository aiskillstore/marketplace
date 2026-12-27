---
name: petal
description: Track project work, to-dos, findings, and evidence-based completion in a local Petal workspace. Use automatically for substantial project work to track tasks, findings, and progress; resolve the current project workspace, or ask Yes/No before creating a missing workspace. Also use when the user asks to manage Petal items or list, pin, unpin, archive or unarchive workspaces.
---

# Petal

Petal stores all projects in one local Git repository under `~/.config/petal/data/projects/ID` (or `PETAL_HOME/data`). Use the `dataDir` returned by the CLI, not old per-project backup copies. Checkpoints stay local unless an origin is connected in Settings; never checkpoint or push without the user’s instruction. Petal stores project work locally; it can help the user resume a linked session without sending prompts. Use its CLI from the project directory. Resolve the current workspace before tracking work. Do not silently skip tracking just because the project is new.

## Live sessions

Use `petal sessions tools` for installed providers and `petal sessions list` for local links. Only link a session when its verified ID and selected task refer to this work. In a registered checkout with CODEX_THREAD_ID, use `petal sessions attach codex current --profile Work --file FILE --row ROW`, substituting the actual label and task identifiers. Omit the profile if unknown. For other agents use the exact provider and session ID supplied by the client. Use `petal sessions link KEY --file FILE --row ROW --role Reviewer` for review handoffs. Never guess from a branch, approve requests, infer account identity, or treat a stopped session as task completion. Keep session metadata out of shared evidence. Leave focusing and resuming to the user.

## Organize workspaces

Use `petal projects` to see all registered IDs, names, roots and the boolean fields `pinned` and `archived`. Filter with `petal projects --active`, `petal projects --archived` or `petal projects --pinned`. Combine `--active --pinned` for visible pins.

For a requested change, match the exact workspace ID using its name and root. Ask if ambiguous. Run the requested command and verify the returned flags.

- `petal projects pin --project ID`
- `petal projects unpin --project ID`
- `petal projects archive --project ID`
- `petal projects unarchive --project ID`

Pins appear first in the Workspace dropdown. Archived workspaces move to Archived and retain their pin when restored. These settings stay in the local registry. Tasks, notifications, direct links and checkpoints still work for archived projects.

For these operations alone, skip task tracking and workspace creation. Never change these flags unless requested.

## Connect this project automatically

1. Run `petal task list` from the source project's working directory. The CLI chooses the nearest registered root; this is the workspace to use automatically. Keep its returned project ID for subsequent commands. Never select the first workspace merely because it exists.
2. If the CLI reports no matching workspace, identify the actual source project root (not a temporary directory, dependency folder, or the Petal installation). Ask the user: **“Create a Petal workspace for this project? Yes / No”**, naming that root and the proposed workspace name. Explain that its JSON stays in the shared local data repository and that `init` adds a managed section to `AGENTS.md` and `CLAUDE.md` while preserving existing instructions.
3. Wait for the answer. After **Yes**, run `petal init /absolute/project/root --name "Project name"`, then `petal task list` from that source root and use its returned ID. An explicit request to set up that named project already counts as Yes; do not ask twice. After **No**, continue the user's work without creating a workspace, writing tracking data elsewhere, or asking repeatedly in the same task. Never treat silence as Yes.
4. If the CLI is unavailable, report the setup problem and offer the documented installation steps. A missing executable, invalid registry, permission failure, or corrupt tracker is an error, not proof that no workspace exists. Do not initialize over errors or claim tracking succeeded.

Skills are instructions, not a background service: invoke the CLI as work progresses. A global skill can be relevant in any project; the project instruction files reinforce its use in future sessions.

1. Run `petal projects` to identify the exact project; use `--project ID` when the working directory is ambiguous. Never use a different project's data as a fallback.
2. Run `petal task list --project ID`. This returns files, rows, current revisions, and the project configuration. Read `configuration.statuses` and `configuration.fields` before writing; do not assume a status vocabulary from another project. Read existing evidence before changing an item. Keep the file and stable ID associated with the user's work.
3. Add work with `petal task add --project ID --title "Concrete outcome" --file data/feature.work.json`; use `--todo` for a to-do. Existing projects may use other collection paths shown by task list.
4. To update, write only changed fields to a temporary JSON patch and run `petal task update ID --project ID --file data/feature.work.json --input /tmp/petal-patch.json --revision REVISION`. Revisions come from the latest list response. A conflict means reread and reconcile; never blindly retry with a fresh revision.

The default workflow is **To do → Doing → Waiting → Done**. Projects can customize names, order, colors, and completion rules in Settings. Use exact status names from the selected project's configuration. A status with `complete: true` means no required work remains; do not infer completion from its name. To-dos continue to use `done: true/false` independently of progress statuses. Custom field keys and types come from `configuration.fields`; undeclared nested evidence remains supported. Clearing a configured field with a null CLI patch removes that optional field.

Do not change a project's schema or migrate statuses merely to record work. Configuration changes require a preview and explicit mappings for renamed or removed statuses; existing configuration and tracker revisions must still match when applied. The app journals migrations for recovery and preserves creation/status timestamps during label-only mappings.

Maintain `progress` as an integer 0–100 based on completed scope and verification, not elapsed time or optimism. Update it after material findings or completed steps. Explain non-obvious estimates in `statusDetail` or `retestingSummary`. Leave an unassessed percentage absent. Configured completion statuses display 100%; do not mark work done while required verification or deployment remains outstanding. `est` is a brief remaining-effort estimate (e.g. `45 min`); `difficulty` is an assessed integer 1–100. These planning fields are maintained by the agent, not fabricated at initialization beyond 0 for new unstarted work.

Keep user comments, arbitrary nested evidence, IDs, and creation dates intact. The CLI manages lifecycle timestamps. Patch findings into `rootCause`, implementation into `howFixed`, and verification into `retestingSummary` / `retestingFindings`. Update only rows within the current task's scope. Never delete unrelated rows, checkpoint, push, publish, or change another project merely to keep a tracker tidy.

If Petal fails, report the exact operation and error. Do not bypass its validation with whole-file rewrites. The skill does not grant permissions beyond the user's request. Cloud-only ChatGPT or Claude sessions cannot use the local CLI without a supported local connection; do not claim an installation grants that access.

## Choose meaningful collection icons

Petal bundles hundreds of optimized, local Simple Icons logos and Lucide work symbols. When creating or organizing collections, choose a recognizable logo for an actual provider/stack (PostHog, GitHub, Docker, Next.js, databases, etc.), or a fitting work symbol (bug variants, server, testing, security, migration, notifications). Base the choice on inspected filenames and work; do not invent provider associations.

- Search: `petal icons list --search posthog` or `petal icons list --search bug`. The JSON includes catalog IDs, asset paths, kinds, and provenance.
- Assign: `petal icons set --project ID --file data/ACTUAL_FILE.json --icon brand-posthog`. Use a file path returned by task list and a catalog ID returned by icons list. These commands update only the existing icon metadata, not rows, evidence, dates, statuses, or workflow configuration.
- Reassign all collections when requested: `petal icons auto --project ID`. This replaces collection icon choices based on filenames and bounded task-title context. Use individual `set` commands for deliberate overrides; do not run `auto` after carefully setting overrides unless the user wants them replaced.
- New collections using generic icons also receive automatic display inference. Explicit assignments remain authoritative.
- One SVG can serve several files: CSS masks derive a stable hue from each collection’s path and adjust luminance for light/dark mode. Never duplicate or recolor SVG assets merely to distinguish collections. Preserve the `{ "data/path.json": { "icon": "icons/brand-posthog.svg" } }` metadata structure and unrelated entries.

Icon assignment never commits or pushes. Respect the user’s publication instructions for private workspace data separately from the public Petal app. After updating the Petal skill bundle, `petal setup` refreshes managed agent installations.
