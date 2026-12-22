## BackOnThread project tracking

For this project's tracked work use the BackOnThread skill. At the start of work check the saved stacks and current task using `--session-source claude` for CLAUDE_CODE_SESSION_ID or `--session-source claude-legacy` for the legacy CLAUDE_SESSION_ID when available. Ask before changing focus or taking over another chat's stack. Require an explicit handoff for a transfer. Keep STACK, STACK ALL, TREE, ROADMAP, HISTORY, ARTIFACTS, COMPONENTS, STATUS and HELP read-only. If the skill is unavailable, preserve existing state and ask to reconnect BackOnThread.

## Stack lifecycle

Use **DONE** to finish the current task. Include the result, decisions, evidence and any remaining issues. A child returns you to its parent and gets a saved name such as `main@2`. Use **REOPEN main@2** to pick it up again. **RELEASE** leaves unfinished work available. **ARCHIVE** keeps inactive work out of normal navigation.

STACK, STACK ALL, TREE and REVIEW show unfinished work first. Use the counted filters to find completed or archived work. Filters change only the preview.
