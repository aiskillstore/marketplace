# BackOnThread privacy policy

BackOnThread saves task history on your computer so you can resume work in another conversation. The bundled helper runs locally. It does not send model requests or upload your project history to the maintainers. Your AI client, installation tools and any services you choose to use have their own data practices.

## What gets saved

| Feature | Data and location |
| --- | --- |
| Project skill or plugin | By default, `.backonthread/state.json` in your project stores task descriptions, checkpoints, next steps, timestamps, history, hashed ownership identifiers, artifact paths and hashes, and component records. |
| Optional shared storage | Enrolled projects use `~/.local/state/backonthread/registry.db` or the directory selected by `BACKONTHREAD_HOME`. The database includes absolute project paths. Each enrolled project retains a local locator. |
| Optional activity monitoring | The registry records event times, project folder names, client names, actions and relative paths. The activity table excludes prompts, file contents, patches and raw session identifiers. |
| Separate standalone CLI | This workflow uses its own SQLite registry, normally `.collab/collaboration.db` in the installation checkout. It stores registered project paths, work history and ownership information separately from the plugin. |

A checkpoint contains the text you or your agent choose to save. If that text includes secrets or excerpts from a chat, they become part of the history. Artifact verification reads local files to compute hashes. Keep private state, exports, backups and machine-specific configuration out of shared commits and sync folders. Anyone who can read these files may see their contents.

## What can leave your computer

Your agent may include saved context or command output in a conversation. Optional startup hooks provide context to your client. If you use a hosted model, that client may send the context to its provider. Check your client’s settings before working with confidential data.

Installing or updating may contact GitHub, your marketplace or a package registry. The [Skills CLI](https://skills.sh/docs/faq) can report installation telemetry. Public GitHub issues are visible to others. Use fictional examples when asking for help.

## Controls and retention

Standard plugin setup starts no background service. Startup hooks, edit hooks, shared storage and monitoring are optional. The monitor covers all enrolled projects. Its dashboard listens locally and may be visible to other processes on the same computer.

Activity retention defaults to 30 days and can be set to 1–365 days. The monitor prunes on startup and hourly while running, with a 50,000-event cap. Stopping it preserves previous events. These limits apply only to activity events. Task history and backups remain until you remove them.

To stop monitoring and remove its login job, ask your agent to run the plugin helper’s `service disable`. Remove only the BackOnThread hook entries from each configured client. Before removing any data, stop writers and check which store your project uses. Back up what you want to keep.

- For a standard JSON project, removing its `.backonthread/` folder removes its local saved progress.
- For an enrolled project, use `storage json` in the original folder first. Verify recovery before removing the resulting local state. Shared activity records and backups can remain. Deleting the entire registry affects other projects.
- For the standalone CLI, review all projects sharing its database before removing it. Manage exported reports, backup copies and AI chat history separately.

See the [runtime guide](https://github.com/emoty88/backonthread/blob/main/plugins/backonthread/skills/backonthread/references/runtime.md) for storage and service controls. For privacy questions, use [BackOnThread support](https://github.com/emoty88/backonthread/blob/main/SUPPORT.md). Never include private data in a public request.
