# Choose installation scope

The [BackOnThread skill](../SKILL.md) includes its Python helper, runtime and views. Resolve them relative to this skill. Confirm the intended project root, separate from the skill directory. Check Linux or macOS and Python 3.10+ with fcntl and sqlite3. Run `view HELP --format markdown` before writing anything. Preserve existing instructions and state.

## Use the installed skill

If the user wants this project, proceed directly to [interactive setup](setup.md). No extra download, marketplace or account change is needed. For Google Antigravity and GitHub Copilot use the installed skill. If invoked through an existing personal plugin, reuse it without offering another installation.

When the scope is unclear on first setup in Codex or Claude Code, ask once whether to use the installed skill here or install the personal plugin for that client across projects. Each project keeps its own data. If setup is already complete, do not prompt again.

## Add a personal plugin

Only proceed for an explicit personal installation request or after the user selects that option. Explain the user-level marketplace and plugin changes. Use only the selected client. Check Git and the client CLI. Respect trust prompts. If unavailable, explain the blocker and offer the working skill without installing additional software.

Run the two list commands first. Reuse a matching installation. Skip marketplace registration when the verified source already exists. Stop on a different source, an incompatible version or an ambiguous duplicate. Ask before updating anything. Never delete the original skill, lockfile or project state. A project skill may still take precedence here. Verify the plugin in a separate clean folder and explain any overlap.

For a new registration, use the pinned commands below. After adding the marketplace, list it again and verify the source is https://github.com/emoty88/backonthread.git at v1.3.1. If the client only lists a local marketplace root, check its Git origin and compare HEAD to the pinned tag. Inspect the matching plugin manifest and bundled skill before installing. Stop on any error. Do not bypass client permissions.

### Personal plugin for Codex

```sh
codex plugin marketplace list
codex plugin list
```

For a new installation run these in order, verifying that the catalog resolves to this repository before installing.

```sh
codex plugin marketplace add https://github.com/emoty88/backonthread.git --ref v1.3.1
codex plugin add backonthread@backonthread-plugins
codex plugin list
```

### Personal plugin for Claude Code

```sh
claude plugin marketplace list
claude plugin list
```

For a new installation run these in order, verifying the origin as above.

```sh
claude plugin marketplace add "https://github.com/emoty88/backonthread.git#v1.3.1" --scope user
claude plugin install backonthread@backonthread-plugins --scope user
claude plugin list
```

## Verify and continue

Confirm the plugin is enabled at version 1.3.1 and locate its installed skill through the client. From that copy run `view HELP --format markdown` in a disposable folder. Report any required client reload separately from successful installation. For an installation-only request, stop here. Otherwise return to the selected project and continue [interactive setup](setup.md) once. Reconnect existing projects without initialization. Never enable hooks, services or storage migrations as part of installation.
