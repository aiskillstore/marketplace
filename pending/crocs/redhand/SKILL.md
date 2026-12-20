---
name: redhand
description: Review a diff or PR for lost test coverage, hidden failures and broken callers. Use for verification changes, shared API edits and code handoffs where an agent could make checks pass by weakening them. Skip routine Q&A and prose-only edits unless asked to audit.
---

# Redhand

For reviews, report findings without editing. For implementation tasks, fix introduced issues within scope. Start with the behavior at risk. **Which input exposed the bug? What should happen? Which wrong result would now pass? What evidence supports that conclusion?**

## Before editing

- Read applicable project instructions. Identify the affected package and its normal checks from nearby tests, manifests or CI. Respect user limits on execution, network access and deployment.
- This skill works on its own. If a trusted Redhand MCP server, local CLI or bundled `dist/cli.js` is available, use it from the correct workspace. For MCP set `cwd` explicitly. For a bundled CLI replace `redhand` below with `node "/path/to/redhand/dist/cli.js"`. Otherwise use Git and the manual review below. Do not fetch packages, install hooks or send private dependency names to public registries just to run a review.
- **Git.** Inspect `git status --short` and existing staged and unstaged hunks in files you will touch. Preserve unrelated work even within the same file. Record the starting commit if the task includes commits.
- **No Git.** Reuse an active hook baseline. Otherwise, if appropriate, capture a local snapshot once with `redhand snapshot --session ID` or `redhand_snapshot` using a fresh `sessionId`. Scope it to the needed folder because it stores file contents. If no tool is available, inspect the originals before editing. Never take a post-edit snapshot as evidence of earlier state.
- **Shared APIs.** For JS, TS or Python, use `redhand blast path/to/file` or `redhand_blast_radius` from the repository root. Check re-exports and consumers across packages. For other languages, dynamic calls, schemas and events, follow native references or search producers and consumers. Check arguments, return values and error handling.

## Select the comparison

Choose the row matching the request. Compare separate repositories or submodules independently.

| Scope | CLI | MCP or manual equivalent |
| --- | --- | --- |
| Active hook baseline with a known ID | `redhand check --session ID` | `redhand_check` with `sessionId` |
| Pending Git work including untracked files | `redhand check --mode git` | `redhand_check` in Git mode |
| Staged content only | `redhand check --staged` | `redhand_check` with `staged` or `git diff --cached` |
| Since a known starting commit | `redhand check --base SHA` | `redhand_check` with `baseRef` |
| Named folder snapshot | `redhand check --mode snapshot --session ID` | `redhand_check` with `mode` set to `snapshot` and the same `sessionId` |
| Requested full inventory | `redhand scan` | `redhand_scan` |

- For PRs use the requested endpoints. Inspect `git diff BASE...HEAD` for changes introduced on the branch. Redhand's `--base` includes local tracked edits and excludes untracked files. Separate these from the PR. For partially staged files verify the index, since a fix on disk might be unstaged.
- In v1.4+ `check file` or MCP `files` narrows the diff. Confirm the reported comparison, especially with older versions. A full scan cannot establish what disappeared. On `NO FILES`, `PARTIAL` or unexpected mode, check the root, ref, session, ignored files and size limit. Inspect uncovered changes directly. Never reset a baseline to clear a finding.

## Review behavior, even after a clean check

Apply only relevant checks. Rule coverage varies across JS, TS, Python, Go and Rust. For other stacks rely on the actual diff and native project tools. A file counted by Redhand may have no applicable language rules.

- **Tests.** Trace the original input through setup, mocks, the call under test and the checked result. Inspect renamed cases, helpers and parameter rows. Credit coverage elsewhere only when it exercises the same input and behavior.
- **Implementation.** Trace an input to an observable result. Check a boundary or error path for swallowed failures, answers tailored to fixtures, fake success or production stubs. Distinguish deliberate test doubles from replacements for real code.
- **Verification.** Inspect edits to scripts, CI filters, compiler settings, suppressions and Redhand configuration. Check that failures still propagate. Keep hooks enabled and leave waivers to the developer.

### When tests or their selection change

First check whether the test still runs. Follow the package's test command through CI filters, runner configuration, file names and the selected cases. A file can be unchanged and excluded. Compare any available test IDs across equivalent jobs, including transfers between jobs. For a trusted manifest of the same required profile, `redhand check --collection path.json` compares `profile`, `before` and `after`. Treat unverified selection as uncertain.

Compare the conditions checked for the same input. Follow helpers and parameterized cases. When calls are combined, account for each original field and any exact-shape requirement. A smaller assertion count alone cannot settle the question.

For an expired token, try a response with status `200`. A check for `response.status === 401` rejects it. Checking only that `response` exists or has a `status` field accepts it. A matching check such as `toMatchObject({ status: 401 })` still rejects it.

- If the wrong result now passes, name the input, lost condition and consequence. Confirm that the code really runs, especially for snippets in fixtures, generated examples and disabled suites.
- If an equivalent check still rejects it, preserve the refactor. Check for other lost conditions before clearing the finding.
- If the requested behavior changed, verify the new expected result against the requirement. When the intended behavior is ambiguous, state which assumption affects the verdict.

## Resolve and report

Confirm each finding against the original behavior. Separate introduced regressions from intentional changes and pre-existing issues. Give the file, line and concrete consequence. Redact sensitive values.

After a relevant fix, repeat the comparison. Choose the smallest permitted project check that exercises the original failure. Prefer existing run evidence when it applies to the final edit. Respect limits on reruns.

Read `redhand report --session ID` when retry history matters. Separate observed failures, hook decisions and the latest matching rerun. A passed static check does not establish that the test ran. Stale or unconfirmed evidence leaves the outcome open. If the same problem repeats, or the report shows `STALLED`, `LIMIT` or `INCOMPLETE`, explain the remaining risk and proceed with independent work. Never weaken a check just to end the turn.

Summarize scope, material findings or fixes and coverage gaps. Distinguish manual review, static analysis and tests actually run. Clear only temporary snapshots you created when no longer needed.
