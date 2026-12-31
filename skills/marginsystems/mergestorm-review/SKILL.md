---
name: mergestorm-review
description: Review a local branch with Mergestorm Vortex, with Swarm mode on or off, before opening a PR, then apply the findings yourself.
---

# Mergestorm review

Use this skill to review a local git branch with Mergestorm, then apply the findings yourself.

## When to use

Before opening a PR; after a large refactor; when the user says review, audit, second opinion, or "is this safe to merge".

Not for merging, landing, or pushing. For a PR that is already open on GitHub, use the `mergestorm-pr-loop` skill instead.

## Before the PR: the issue review

Vortex reviews the issue against the repository before any code. Wait for its verdict with `mg issue wait N`, which reads the verdict from Vortex itself; never judge it from comment text. Ready or Ready with notes approves the issue; notes do not block, and the PR review checks them against the code. If the verdict is Needs answers, reply once in a comment on the issue: for each blocking point, accept the suggested fix or say why not, and update the issue to match. Vortex then re-checks only those points, once, and approves the issue; a point still open goes to the PR review. After your reply, run the printed `mg issue wait N --after-round R` once. It never returns the verdict you already answered. It exits 8 when no round starts within 10 minutes of the reply: tell the person and stop; do not re-run it in a loop. Start the PR only once the issue is approved. A mention-mode issue that is still `unreviewed` needs no approval, and the wait returns at once for it, so start the PR then too. `mg stack submit` refuses each PR whose linked issue (`Fixes #N`) is not approved on an auto-mode repository, so every layer of a stack needs its own approved issue. On a repository with issue reviews off the wait returns at once. If the wait times out, tell the person. A person can approve early with a comment whose first line is `mergestorm-issue: approve`; never post that command yourself.

## Install (Claude Code / Cursor / Agents)

```bash
mg skill install --claude
mg skill install --cursor
# or all three: mg skill install --claude --cursor --agents
```

That writes `.claude/skills/mergestorm-review/SKILL.md`, `.cursor/skills/mergestorm-review/SKILL.md`, and/or `.agents/skills/mergestorm-review/SKILL.md` in the current repo.

Hand-copy still works: Claude Code project skill `.claude/skills/mergestorm-review/SKILL.md` (or `~/.claude/skills/mergestorm-review/SKILL.md`). Cursor: the same file under `.cursor/skills/mergestorm-review/SKILL.md`; otherwise a rule at `.cursor/rules/mergestorm-review.mdc` with this description and `alwaysApply: false`. Agents: `.agents/skills/mergestorm-review/SKILL.md`.

MCP server:

```bash
curl -fsSL https://mergestorm.ai/install.sh | bash -s -- --mcp
# or: npm i -g mergestorm mergestorm-mcp
claude mcp add mergestorm -- npx -y mergestorm-mcp
```

Cursor `~/.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "mergestorm": {
      "command": "npx",
      "args": ["-y", "mergestorm-mcp"]
    }
  }
}
```

## Preconditions

1. Prefer the `mergestorm` MCP server. Call `whoami`. If MCP is missing, require `mg` on PATH with `mg whoami --json` exit 0. If neither is available, stop and print the install one-liner above. A hosted connection to the Mergestorm MCP server, the kind a chat agent uses, has no `review_submit`: it cannot read your checkout. With only that connection, tell the human that this review runs where the branch is checked out, with `mg` or a local MCP server, and stop. Do not install `mg` yourself to get around it.
2. Call `credits` (or `mg credits --json`). If remaining standard credits are 0, say so and stop.

Ignored bot authors live in Settings → Reviews ("Ignore bot PR authors"), not Agents. Local `review_submit` is a manual review and is not an ignore-list skip.

## Swarm mode

Default: omit `swarm` (the account's saved swarm mode).

- `swarm: "off"`: Swarm off (standard review). Use it for tiny diffs or docs-only changes.
- `swarm: "max"`: Swarm on for deeper first-pass coverage. Use it only when the user asks for the strongest pass.
- `swarm_max: true`: Swarm Max. Uploads the committed repository, runs Swarm, and searches all of it for what the change breaks. Use it only when the user asks for Swarm Max by name; it costs more than Swarm. Not with `diff` or `swarm: "off"`. Further findings have `listed: true`.
- Swarm needs a paid plan, or pack credits that remain; without either the review runs as `off`.
- `router` and `specialists` are deprecated and ignored; use `swarm` instead.

## Submit

Call `review_submit` with `wait: false` (the default) on the repo cwd (git collect when `diff` is omitted). Pass one or two sentences of intent in `context`. Pass an ADR or spec as `context_files` when one exists in the repo under review, never from outside it. Do not paste the diff into context.

Optional: `thread`, `idempotency_key`, `wait`, `timeout_s`. Submit returns without waiting. Record `job_id` as soon as it returns, then loop `review_wait` with that `job_id` and `timeout_s: 45` until the job finishes. Each call is one 45s slice. On timeout, call `review_wait` again with the same `job_id`. Do not pass 300; hosts drop long MCP calls. Explicit `wait: true` also defaults to one 45s slice.

Call `review_list` before any resubmit, including when a submit or wait call is interrupted. Resume the existing job with `review_wait` (`timeout_s: 0` reads it once without waiting); do not create a second job because a slice died or the submit response was lost.

Status handling:

- status is `no_changes`: success. The branch matches the selected base, no review job was submitted, and no review credit was used. Stop unless the user expected a different base.
- status is `rate_limited`: wait `retry_after_seconds`. Use `review_list` or `review_wait` for an existing in-flight job before resubmitting. Do not immediately resubmit the same diff.

## Apply findings

Read `findings.inline` (and `off_diff` / `offDiff`) sorted by severity. Fix or explain each. Never silence a finding by deleting the test. Then submit again on the same branch so the thread chains, with `context` stating what was addressed.

## Never

- land, merge, push, or open a PR
- call stack authoring or land commands
- wrap the CLI in a shell escape hatch
- claim a finding is fixed without a diff that touches its path
- resubmit an identical failing diff (that burns a credit)
- treat `no_changes` or `rate_limited` as a failed review that needs an immediate resubmit
- pass `--context-file` or `--context` contents from outside the repo under review

## Fallback (no MCP)

```bash
mg review --json --context "…"
# optional: --swarm off|normal|max --swarm-max --context-file … --thread … --wait / --no-wait --timeout
# context files must live inside the repo under review
```

Parse stdout as one JSON object (`mergestorm.review_job/v1`). Exit 0 includes `no_changes`. Exit 5 means detach and poll with `mg status <id> --json --wait`. Exit 7 means `rate_limited`: wait `retry_after_seconds` before trying again.
