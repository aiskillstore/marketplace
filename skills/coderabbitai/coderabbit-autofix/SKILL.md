---
name: coderabbit-autofix
description: Apply fixes from existing CodeRabbit PR feedback or saved review findings. Use when the user asks to autofix or address CodeRabbit findings; use coderabbit-review for a new review or a review-and-fix cycle.
metadata:
  version: "0.2.0"
---

# CodeRabbit Autofix

Work through existing findings without starting a new review. Preserve the
user's PR, review ID, selected comments, repository and revision. A request to
autofix all valid findings authorizes that batch of local changes; preview or
explanation requests remain report-only. This skill fixes the local checkout;
it does not enable a hosted autofix watcher or create a remote coding job.

## Select the findings

Use findings already available in the conversation when their source and scope
are established. Otherwise retrieve only the requested source:

- **Current GitHub PR comments:** follow [PR feedback](references/pr-feedback.md),
  retaining thread identity, pagination and resolved/outdated state.
- **Saved local findings or PR prompts:** follow
  [CLI retrieval](references/cli-workflows.md). Preserve the original review
  identity. For unresolved current comments, use the thread-aware route above.
- **An existing MCP review:** recover its original ID with the available
  `get_code_review` tool and every result page. Never start a replacement run.

If no source can be resolved from the request or current branch, ask for the
missing target. For a new review, use `coderabbit-review` if installed; report
that prerequisite when it is absent instead of inventing a review procedure.

## Apply the requested fixes

Follow [the shared fix procedure](references/fixes.md). Independently validate
findings against the current checkout before editing, preserve unrelated work,
and run the relevant checks. Ask for per-finding decisions only when the user
requests a guided walkthrough. Commit, push, comment and thread resolution
follow only the user's requested scope.

Report applied, skipped and remaining findings, their original severity and
source locations, and the actual check results. Fixing existing feedback does
not start a new paid review or establish that the original review completed.
