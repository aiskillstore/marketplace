# Compact recovery and optional local services

Standard mode keeps schema 1 JSON in each project's private `.backonthread/` folder. A normal install or an update starts no service, adds no hooks and migrates no project. All nine views, checkpoints and handoffs work offline.

Use the [helper convention](../SKILL.md). For a source checkout, the following shell function runs the same commands. Set PROJECT to an existing trusted project and run from the repository root.

```sh
helper="$PWD/plugins/backonthread/skills/backonthread/scripts/backonthread.py"
trail() { python3 -I "$helper" --root "$PROJECT" "$@"; }
trail boot
```

## Recovery without monitoring

`boot` reads the current project. The controlling chat gets its task, parent return points, latest checkpoint and next action. Other chats see at most ten choices, with short goals for available work. Use `list` for more choices or `--stack KEY resume` to retrieve details. A preview never claims a stack. Confirm transfers explicitly.

For a startup hook, choose a stable, trusted copy of the whole skill. Run `hook-config CLIENT` using the appropriate client below.

| Client | Project file | Startup entry |
|---|---|---|
| `codex` | `.codex/hooks.json` | `hooks.SessionStart` |
| `claude` | `.claude/settings.local.json` | `hooks.SessionStart` |
| `antigravity` | `.agents/hooks.json` | `backonthread.SessionStart` |
| `copilot` | `.github/hooks/backonthread.json` at the repository root | `hooks.sessionStart` with `version` set to 1 |

Antigravity and Copilot receive a client-specific session prefix derived from the native ID. Apply that prefix to each helper invocation in this chat only. If a new hook changes the identity of an existing owner, preview first and get explicit approval for any handoff. Keep generated configuration local, especially repository hooks that could run in another checkout.

The output is a proposed JSON fragment containing local absolute paths. Show the user the command, destination and scope. After approval, merge the startup entry into the corresponding file. Preserve other settings and avoid duplicate entries. Keep machine-specific files private. Review the hook in the client. In a new chat, verify that the BackOnThread startup context arrived without running tools. If the client skips it, use `boot` manually.

## Shared SQLite registry

Ask before enrollment. Stop other writers, verify the current project and back up its private folder and referenced files. Run `storage sqlite` once per selected project. BackOnThread validates the existing records, commits a project row to the registry, verifies the result and replaces the state file with a small locator. Previous clients cannot read this locator. Use the updated skill in all clients. Confirm `boot` and a keyed `resume` match the original task, revision and next action.

The registry lives at `~/.local/state/backonthread/registry.db` by default. Set `BACKONTHREAD_HOME` to a private absolute local directory to override it. Use the same directory for all clients, shell commands and hooks. The registry contains absolute project roots. Each project retains independent stack names, ownership, checkpoints, artifact hashes and components. Server-free operation remains available.

- **Back up** with `backup /path/to/new-private-copy.db`. Choose an unused filename in a private directory. It includes every enrolled project and any monitor events. Keep the project locators, source files and artifacts too.
- **Move or downgrade** by stopping monitoring and running `storage json` in the original directory before moving. Verify `resume` and back up the portable state. The project leaves the registry. Other enrolled projects are unaffected.
- **Recover** by stopping writers and monitoring, preserving the current files and restoring a verified database backup with its matching project locators and paths. Missing or mismatched records fail closed. Never run `init` to repair them.

## Monitoring is optional

Ask once during setup if the user requests additional features. Explain that the service watches **all enrolled SQLite projects** and opens a local dashboard. Start only with consent. State-only JSON users can keep startup hooks without monitoring. Read `install --learn-more` for a brief explanation.

| Choice | Helper command | Behavior |
|---|---|---|
| Standard | `install --mode disabled` | Default for new installs. No monitor or login job. |
| On demand | `install --mode on-demand` | Prepare preferences. Run `service start` when needed. |
| Always on | `service enable` | On macOS only, start now and register the local.backonthread.monitor user login job. |

The interactive `install` menu also offers these choices. A noninteractive reinstall without flags preserves the saved preference. A fresh one defaults to Standard. Use `service status` to get the loopback dashboard address, scan coverage, CPU time and peak memory. The port is chosen at startup. `service stop` pauses the process while retaining login preferences. `service disable` stops monitoring and removes BackOnThread's login job. Before moving the helper, uninstalling it or changing client plugin versions, disable the job and remove only the related hook entries. Recreate approved hooks from the new helper path.

For session activity and edit warnings, generate `hook-config CLIENT --edits` for each enrolled root. Follow the same review process as for startup, keeping one SessionStart entry. Edit hooks inspect target paths locally for Codex apply_patch and Claude Edit, Write and MultiEdit. Antigravity reports write_file and edit_file targets. Copilot reports recognized create, edit, str_replace_editor and apply_patch targets. These two clients show overlaps on the dashboard. The hooks make no permission decisions. Overlap means two sessions recently targeted the same path. A tool request can fail. Filesystem samples alone cannot identify an author. Changes from shell commands and external editors have no attributed edit warning.

## Data and limits

The monitor records event time, project folder name, client, action and relative path. Paths can reveal private details. The dashboard is read-only and visible to other local processes. No prompts, file contents, raw session identifiers or patches enter the activity table. Session hashes used for overlap checks stay in memory. BackOnThread sends no model requests. Injected context and warnings use ordinary conversation tokens. No automatic checkpoints are generated.

While stopped, edit `settings.json` in the registry directory. Use the CLI for mode and login changes. The `monitoring` switches are `file_changes`, `agent_activity` and `conflict_detection`. An initial opt-in enables all three. `scan_seconds` defaults to 15, `conflict_seconds` to 300 and `privacy.retention_days` to 30. Keep both content logging flags false. Restart after changes.

Scanning uses CPU, memory and disk I/O. It skips hidden paths, symlinks and common build and dependency folders. Incomplete or oversized scans above 20,000 entries per root are skipped. Changes between scans may be missed. Edit hooks process up to 64 paths per operation. The monitor keeps up to 50,000 events and expires old records on startup and hourly while running. Disabling monitoring preserves existing records. Snapshots and exports can contain sensitive information.
