# Bash — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Every Bash script sets `set -Eeuo pipefail`, `IFS=$'\n\t'`, quoted expansions, `--` flag terminators, and a `trap cleanup EXIT` handler.
- [ ] File traversals use null-delimited `find -print0` + `while IFS= read -r -d ''` with zero `ls` parsing or `eval` usage.
- [ ] `bash -n` and `shellcheck -x --severity=warning` pass with zero findings.

## 2. Runtime & Reliability Verification

- [ ] Tests containing spaces, newlines, and leading hyphens (`-weird file.txt`) sync cleanly with exact SHA-256 manifest parity.
- [ ] Concurrent invocations fail fast on `flock -n` without corrupting the destination tree.
- [ ] Interrupting mid-copy cleans up the `.stage-sync.*` temp directory via `trap` leaving the live `--target` untouched.
