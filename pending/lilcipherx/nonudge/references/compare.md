# Optional local comparison

Use Node.js 20+ and Git from the repository root. Resolve `NN` to `scripts/nonudge.mjs` beside this skill's SKILL.md. Use the host's actual path. Keep the task ID for this work only. If unavailable or work has already started, compare manually and be precise about what you can verify.

## Capture before editing

Example for an edit to pricing and a test, preserving an existing discount formula on lines 4–6:

```sh
id=$(node "$NN" start --need pricing --need regression --only src/cart.js --only tests/cart.test.js --keep src/cart.js:4-6)
```

Use short, non-sensitive labels. Repeat flags as needed. Omit `--only` when the user hasn't set a hard boundary and the necessary paths are uncertain. Paths are relative to the root. Pass `--keep FILE` for an entire regular file, or `--keep FILE:START-END` for a 1-based range. Pick a unique, meaningful block. Protect exact text only if it really must remain unchanged. Check behavioral requirements separately.

## Check before finishing

Run the project's own focused tests first. Mark only outcomes with directly observed evidence. Supply all met labels again at each check. Omit a label when it is unresolved.

```sh
node "$NN" check "$id" --met pricing --met regression
```

- Exit 0 means no configured discrepancy. The labels are your attestations. The tool cannot prove that tests passed or discover a requirement you forgot to record.
- Exit 1 requests review. Resolve missing outcomes. Inspect paths outside the boundary and changes to protected text. Compare pre-existing edits by hand. A touched dirty file stays flagged even for a legitimate edit. Preserve the user's work, verify it and explain any unresolved overlap. No automatic rollback.
- Exit 2 means no reliable comparison. Check manually. If HEAD moved, include the intervening revisions. Avoid relabeling a later state as the original baseline.

Run `node "$NN" clean "$id"` after the last comparison, including on errors. This removes this task's temporary snapshot. It contains relative paths, labels, modes, object IDs and hashes. Treat it as private. It stores no source text.

The helper checks Git-visible paths and selected regular files. Ignored changes, submodule internals and transient edits are outside its general view. It cannot attribute concurrent edits. A protected line block may move intact. Hashes cannot verify behavior. No host hooks are installed.
