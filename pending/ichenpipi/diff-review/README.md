# diff-review

English | [简体中文](README.zh-CN.md)

Review proposed or completed changes, or compare two versions of a file or directory.

## Quick start

Run this command from your project directory. The [Agent Skills CLI](https://github.com/vercel-labs/skills#install-a-skill) requires Node.js 22.20 or later.

```sh
npx skills add https://github.com/ichenpipi/diff-review --skill diff-review
```

After installation, try this in a new session.

> Use diff-review to show me the proposed changes. Wait for my approval before applying them.

### Installation instructions for agents

1. Identify the target project and client. Install at project scope unless the user specifies another scope.
2. If the destination already has a copy, check its contents and source first. Run the following command from the target project. Replace `<client-id>` with the target client ID, such as `codex`. Add `--global` if the user requests a user-level installation.

   ```sh
   npx skills add https://github.com/ichenpipi/diff-review --skill diff-review --agent "<client-id>" --yes
   ```

3. For a manual installation, copy the complete skill directory using the [manual installation steps](#manual-installation).
4. Check the installed path and confirm it includes `SKILL.md`, `LICENSE`, `scripts/`, `references/`, and `assets/`. Follow [Verify your installation](#verify-your-installation) in a new session, then report the installed path and verification result.

### Manual installation

Download the repository source. Copy the extracted files into a `diff-review` directory in a skill location supported by your client. Keep `SKILL.md`, `LICENSE`, `scripts/`, `references/`, and `assets/` together. The skill follows the [Agent Skills specification](https://agentskills.io/specification).

| Client | Project skill directory |
| --- | --- |
| Codex, Cursor, Gemini CLI, OpenCode, GitHub Copilot CLI, Antigravity | `.agents/skills/diff-review/` |
| Claude Code | `.claude/skills/diff-review/` |
| GitHub Copilot in VS Code | `.github/skills/diff-review/` |
| Cline | `.cline/skills/diff-review/` |
| Windsurf | `.windsurf/skills/diff-review/` |
| OpenClaw | `skills/diff-review/` in the agent workspace |
| Qwen Code | `.qwen/skills/diff-review/` |
| Trae | `.trae/skills/diff-review/` |

For other clients and user-level installation, see your client's skill documentation. [Client directory reference](https://github.com/vercel-labs/skills/blob/main/docs/agents.md) · [VS Code skill locations](https://code.visualstudio.com/docs/agent-customization/agent-skills#skill-locations)

## Viewers and requirements

The skill scripts require Python 3.8 or later. Use `python3` or `py -3` in place of `python` where appropriate.

| Viewer or output | Additional requirements |
| --- | --- |
| [Pierre Diffs](references/pierre-diffs.md) | Git, Node.js 22 or later, and npm. A browser opens the offline HTML report. |
| [difit](references/difit.md) | Git, Node.js 22.12 or later, npm, and a browser that can reach the local server |
| [Beyond Compare](references/beyond-compare.md) | Installed Beyond Compare and a desktop session |
| [VS Code](references/vscode.md) | Installed VS Code 1.96 or later and a desktop session. Use a non-Snap build on Linux. |
| [Patch export](SKILL.md#export-a-patch-without-a-viewer) | Git |

To set up a web viewer in advance, run the npm command in its guide from the skill directory. If dependencies are missing, the agent follows the guide and retries the viewer. The skill uses the applications and runtimes already installed on your system.

## Verify your installation

Open a new session in your client. Ask it to use `diff-review` to compare two files with different contents. Check that the client loads the skill and shows the expected differences for the files you named.

## Share a review

For an offline review, ask for a Pierre Diffs HTML report. The reviewer can open it in a phone or desktop browser.

> Use diff-review to compare `before.txt` and `after.txt` and generate an offline HTML report.

Before sharing the HTML, check what it contains. The report may include full copies of changed files. Use `--diff-only` to keep just the diff and its usual context. Passing `--original-path` writes the local project path into the report. See the [Pierre Diffs guide](references/pierre-diffs.md) for the limits on full-file context.

If you need a Git patch, pass the two snapshot paths and write the patch to a new file outside them.

```sh
python -B "<skill directory>/scripts/open_review.py" "<Before path>" "<After path>" --patch-file "review.patch"
```

The script reports the patch path as JSON. Check the patch or attach it from the agent if your client supports file downloads. See [SKILL.md](SKILL.md) for the full review workflow.

## License

The original project code and documentation are available under the [MIT License](LICENSE). Third-party components retain their own licenses.

## Third-party notices

The Pierre Diffs viewer includes [Pierre assets](assets/pierre-diffs/LICENSE-pierre.txt) and [Geist fonts](assets/pierre-diffs/LICENSE-geist.txt). See the [bundled dependency sources](assets/pierre-diffs/licenses/README.md) for third-party notices and grammar source files. When sharing a report, provide the applicable notices separately and tell recipients how to obtain the corresponding MPL-licensed grammar sources.
