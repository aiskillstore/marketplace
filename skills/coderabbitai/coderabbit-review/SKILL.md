---
name: coderabbit-review
description: Review code changes with CodeRabbit, inspect existing PR feedback or saved findings, and apply independently validated fixes when requested. Use for local code reviews, CodeRabbit PR comments, and review-and-fix workflows.
metadata:
  version: "0.4.0"
---

# CodeRabbit Review

One workflow for new reviews, existing feedback, and requested fixes. Preserve
the user's repository, revision, directory and finding selection. A review-only
request reports findings without edits. Review-and-fix requests stay in this
workflow. `coderabbit-autofix` is the dedicated entry point for fixing existing
findings and reuses this workflow's retrieval, validation and fix procedures.

## Choose the source

- **New review of local changes:** follow [local review](references/local-review.md).
  Use the installed, authenticated CodeRabbit CLI. A hosted MCP connection does
  not authenticate the CLI or provide a local launcher. Do not call
  `start_code_review` for this package's local workflow.
- **Existing GitHub PR feedback:** follow [PR feedback](references/pr-feedback.md).
  Fetch and validate the selected comments without starting a new review.
- **Saved local findings or PR fix prompts:** follow
  [CLI retrieval](references/cli-workflows.md). Preserve the existing review ID;
  don't rerun a review to retrieve its output. For unresolved current PR
  comments, use the thread-aware PR workflow instead of a flat prompt.
- **An existing MCP review:** recover its original ID with the available
  `get_code_review` tool and all result pages. Do not retry an uncertain MCP
  run through the standalone CLI.

Use the supplied target and conversation to choose the source. If “review my
PR” leaves new analysis versus existing feedback ambiguous, inspect the PR
context first and clarify only if that decision is still unresolved. Connection
or settings requests belong to `coderabbit-config`; Deep Scan backlog requests
belong to `coderabbit-secure`.

## Fix requested findings

Follow [the shared fix procedure](references/fixes.md) for validation,
authorized local edits, relevant checks and any requested publication.

## Return the result

Include the target and reviewed revision/scope, actual completion status,
findings with original severities and source locations, coverage limits, any
applied fixes, validation results and remaining work. Missing evidence stays
unknown. A skipped, failed or incomplete review is never a clean review.

Use the source's own identifiers and severity labels; don't invent a new
severity system. For a delegated call, return this information to the caller
and leave user interaction and final presentation to it. Local cards follow
[the receipt contract](references/local-review-card.md): only the caller may
present an eligible final receipt, once. Never send raw findings or CLI output
to a presentation tool. Keep internal IDs out of ordinary user-facing prose
unless needed for recovery or requested by the user.
