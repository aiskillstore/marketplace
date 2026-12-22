# Choose installation scope

The [BackOnThread skill](../SKILL.md) includes its Python helper, runtime and views. Resolve them relative to this skill. Confirm the intended project root, separate from the skill directory. Check Linux or macOS and Python 3.10+ with fcntl and sqlite3. Run `view HELP --format markdown` before writing anything. Preserve existing instructions and state.

Before upgrading an older installation, check the [upgrade steps](runtime.md#upgrade-from-an-earlier-version) while the old helper is still available.

## Use the installed skill

If the user wants this project, proceed directly to [interactive setup](setup.md). No extra download, marketplace or account change is needed. For Google Antigravity and GitHub Copilot use the installed skill. If invoked through an existing personal plugin, reuse it without offering another installation.

When the scope is unclear on first setup in Codex or Claude Code, ask once whether to use the installed skill here or install the personal plugin for that client across projects. Each project keeps its own data. If setup is already complete, do not prompt again.

## Add a personal plugin

Only proceed for an explicit personal installation request or after the user selects that option. Explain the user-level marketplace and plugin changes. Use only the selected client. Check Git and the client CLI. Respect trust prompts. If unavailable, explain the blocker and offer the working skill without installing additional software.

Run the two list commands first. Reuse a matching installation. Skip marketplace registration when the verified source already exists. Stop on a different source, an incompatible version or an ambiguous duplicate. Ask before updating anything. Never delete the original skill, lockfile or project state. A project skill may still take precedence here. Verify the plugin in a separate clean folder and explain any overlap.

## Verify the release before installation

Obtain the full 40-character commit ID for v1.5.0 from an independently trusted release record, such as the approved [release notes](https://github.com/emoty88/backonthread/releases/tag/v1.5.0) or your organization's pin. Set `BACKONTHREAD_COMMIT` to that value. Never derive it from the downloaded checkout, a moving branch or the current tag target. Stop if the trusted ID is unavailable or differs. Review these commands before running them.

Choose a new stable absolute path outside the project under a private directory you own. Set `BACKONTHREAD_DIR` to that path. Keep the checkout in place for a local marketplace. Run this block in one shell, then use that shell for the selected install command. The checkout must remain unmodified until installation completes.

```sh
check_backonthread_pin() (
    expected=${BACKONTHREAD_COMMIT:?Missing approved release commit}
    dir=${BACKONTHREAD_DIR:?Missing checkout path}
    case "$expected" in *[!0-9a-f]*) exit 1 ;; esac
    test "${#expected}" -eq 40 || exit 1
    case "$dir" in /*) ;; *) exit 1 ;; esac
)
verify_backonthread() (
    check_backonthread_pin || exit 1
    dir=$BACKONTHREAD_DIR
    test ! -L "$dir" || exit 1
    test "$(git -C "$dir" rev-parse --show-toplevel)" = "$dir" || exit 1
    test "$(git -C "$dir" remote get-url origin)" = https://github.com/emoty88/backonthread.git || exit 1
    test "$(git -C "$dir" rev-parse --verify HEAD)" = "$BACKONTHREAD_COMMIT" || exit 1
    changes=$(git -C "$dir" status --porcelain --untracked-files=all --ignored) || exit 1
    test -z "$changes"
)
prepare_backonthread() (
    check_backonthread_pin || exit 1
    dir=$BACKONTHREAD_DIR
    umask 077
    mkdir "$dir" || exit 1
    git clone --no-checkout --depth 1 --branch v1.5.0 https://github.com/emoty88/backonthread.git "$dir" || exit 1
    test "$(git -C "$dir" rev-parse --verify HEAD)" = "$BACKONTHREAD_COMMIT" || exit 1
    git -C "$dir" checkout --quiet --detach "$BACKONTHREAD_COMMIT"
)
prepare_backonthread && verify_backonthread
```

On any failure stop before copying, registering, running or installing anything from the checkout. Use a physical path without symlink aliases. On later installs from the local marketplace, recheck the commit, origin and clean tree. Verify the installed skill against the reviewed source before use. Apply this process again for each update.

### Personal plugin for Codex

```sh
codex plugin marketplace list
codex plugin list
```

For a new installation use only the verified local checkout. Stop on any error.

```sh
verify_backonthread && codex plugin marketplace add "$BACKONTHREAD_DIR" &&
codex plugin add backonthread@backonthread-plugins &&
codex plugin list
```

### Personal plugin for Claude Code

```sh
claude plugin marketplace list
claude plugin list
```

For a new installation use the same verified local checkout. Stop on any error.

```sh
verify_backonthread && claude plugin marketplace add "$BACKONTHREAD_DIR" --scope user &&
claude plugin install backonthread@backonthread-plugins --scope user &&
claude plugin list
```

## Verify and continue

Confirm the plugin is enabled at version 1.5.0 and locate its installed skill through the client. From that copy run `view HELP --format markdown` in a disposable folder. Report any required client reload separately from successful installation. For an installation-only request, stop here. Otherwise return to the selected project and continue [interactive setup](setup.md) once. Reconnect existing projects without initialization. Never enable hooks, services or storage migrations as part of installation.
