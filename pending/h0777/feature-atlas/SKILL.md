---
name: feature-atlas
description: Use when tracing features. Map code and change impact. Inspect feature maps, find broken source links, review Git changes, or plan regression tests for a selected project.
license: MIT
metadata:
  version: "0.3.2"
  author: "H0777 and Hermes Agent"
---

# Feature Atlas

## Before opening a project

This package contains instructions only. Use the user's verified **Feature Atlas 0.3.2** launcher outside the selected project. If it is absent or unverified, stop and refer the user to the [v0.3.2 release and verification steps](https://github.com/H0777/feature-atlas/releases/tag/v0.3.2). Setup is a separate user action. Never fetch or install software on the user's behalf. Never execute the project's code.

The user verifies the archive before extraction with GitHub CLI. For macOS or Linux the check is `gh attestation verify feature-atlas-0.3.2.tar.gz --repo H0777/feature-atlas --source-ref refs/tags/v0.3.2 --signer-workflow H0777/feature-atlas/.github/workflows/release.yml`. For Windows substitute `feature-atlas-0.3.2-windows.zip`. Stop on failure. This checks the release origin. It cannot authenticate a modified installation.

In the examples, replace `feature-atlas` with the verified absolute launcher path. Avoid shell aliases and project-local executables. For Windows use the trusted PowerShell bridge with WSL 2 and `$PWD.Path` for the checkout. Check `--version` and `doctor` before the first query. Require matching skill and engine versions, `ok: true`, and working isolation. Report failures and stop. Never bypass the sandbox. See `target`, `sandbox_detail` and `failed` for diagnostics.

## Select the project

Identify one approved checkout and read its agent guide for its project ID, canonical Markdown map, writer and allowed source directories. Ask if ambiguous. Pass `--root` a physical checkout path. The optional root `feature-atlas.json` provides `--project` and `--map` defaults. Preserve each project's privacy boundaries and writer roles. Limit repeated `--scope` arguments to relevant approved source files or directories. Exclude customer data, uploads, secrets and backups. Do not run indexed code, upload results, install project hooks or enable automatic writes. Without read access, request a scoped redacted result from the authorized lead. Do not initialize a map to answer a question.

## Read-only workflows

Replace the sample project, map, file and feature values. Omit `--project` and `--map` below only if the project binding supplies them.

```sh
feature-atlas search --root "$PWD" --project demo --map FEATURES.md --query booking --scope src
feature-atlas trace --root "$PWD" --project demo --map FEATURES.md --feature confirm-booking --scope src --mermaid
feature-atlas impact --root "$PWD" --project demo --map FEATURES.md --file src/notices.py --scope src --depth 2
feature-atlas health --root "$PWD" --project demo --map FEATURES.md --scope src
```

- `index` works without a map. `trace` and `search` without a scope consult the map alone. Keep product decisions, structural candidates, imported test claims and actual runtime evidence separate. An empty graph cannot rule out impact.
- For an approved Dart or Flutter scope prefer `--dart-analyzer` when `doctor` reports it available. Supply `--dart-package NAME` only for the known local package. External packages and dynamic calls can remain unresolved. Without this option Dart uses a regex extractor. Preserve warnings on cold and cached answers.
- Explicitly pass a reviewed `--bindings FILE.json` from the checkout root for precise or multiple targets. Version 2 supports repeated file and symbol targets for one feature. Treat moved lines, ambiguous symbols and out-of-scope files as uncertain. Never infer an exact binding from a suggested line. A recorded file alone does not establish which function implements the feature.
- For `impact` separate direct, one-hop and deeper (up to `--depth 5`) structural paths, uncertain candidates, and product links. Report the path, edge direction, confidence and reasons for reviewing each important feature. Traversal is bidirectional. Use `--symbol LABEL --line N` with `--file` to restrict the starting point.
- Use `impact --diff BASE..HEAD` only on an approved Git root. The tool compares local commits and checks the selected bytes against raw HEAD blobs. Keep the checkout stable. Never substitute `git status` or clean filters for this check. The current graph cannot reconstruct historical relationships for deleted files. Page with `--offset`, `--limit` and `next_offset`. Report excluded or omitted counts.
- `health` checks the map, selected targets and optional imported runs. `health --snapshot` emits comparison data on stdout. Only save to an approved fresh file. `health --baseline before.json` reads a relative snapshot from the same checkout, map, engine, binding selection and scopes. Treat the baseline as user-supplied data.
- `--test-results report.json` requires a matching current checkout and scope fingerprint. `test_plan` recommends follow-up tests without running them. Distinguish absent evidence from a missing test. `--limit` bounds displayed candidates, not related imported runs. Up to 500 runs can be shown across all pages, including failures on uncertain targets. Never claim acceptance from the report. `--format html` emits an offline report on stdout.

## Writing and recovery

Read the actual map and writer instructions before changes. `read` returns a fresh checkout-bound `token`, `map_digest` and revision. `check` is strict. If a source went missing, `read` and queries flag the affected IDs while preserving map history validation. Use `health` to review candidates. `repair --scope …` reads JSON mapping all missing feature IDs to verified replacement files and previews the change. Only a designated writer with approval may apply the same payload using `--writer-approved --expect TOKEN`. Review separate binding files independently.

For authorized `init`, `apply`, `sync` or repair writes use a fresh `read` token for that exact map, even when absent. A raw digest or `missing` is invalid. `apply` and `sync` take a full record on stdin with `id`, `title`, retained `links`, `status` and, where applicable, `source`. Keep proposals planned. For source records prefer `sync` with a scope covering the evidence. Never bypass a failed source check with `apply`. Store no secrets or personal data. Verify with `check` and `trace`.

Code and Markdown have no joint transaction. On `scope_changed_after_write` the map was written but source evidence became uncertain. Recheck the checkout and trace the feature without repeating the write. Reconcile conflicts before a new write. Never remove a writer lock automatically. Share only authorized results.

A separate process removes the private source snapshot if indexing stops unexpectedly. If both processes die or the host loses power, offer `feature-atlas cleanup` with user approval. It removes abandoned staging entries across this account's Atlas cache, skips active indexes and keeps saved graphs. Check `failed` and `busy`. Keep separate OS accounts for separate trust boundaries. Private directory permissions do not isolate programs running under the same user.

For Arabic examples, recovery steps and limits, read [دليل الاستخدام](references/usage-ar.md).
