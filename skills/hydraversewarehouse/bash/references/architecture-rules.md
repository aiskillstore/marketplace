# Bash — Detailed Architecture Guide (GNU Bash 5 / Strict Mode (`set -Eeuo pipefail`), `trap`, `flock` & Null-Safe Iteration)

## 1. Strict Fail-Closed Mode, Safe Quoting & Null-Delimited Iteration

- Begin every Bash script with `#!/usr/bin/env bash`, `set -Eeuo pipefail`, and `IFS=$'\n\t'`, registering a deterministic `trap cleanup EXIT` handler that tears down temporary directories and locks on normal or abnormal termination.
- Double-quote every variable expansion (`"$var"`, `"${arr[@]}"`), store dynamic command flags inside indexed Bash arrays rather than flat strings, and never pass untrusted input to `eval` or unquoted `sh -c`.
- Iterate over arbitrary filenames strictly with null-delimited streams (`find ... -print0 | while IFS= read -r -d '' path; do ... done`) — never parse `ls` output or iterate over unquoted `$(find ...)`.
- Use `--` end-of-options markers before variable path arguments (`rm -rf -- "$tmp_dir"`, `cp -- "$src" "$dst"`) so filenames starting with `-` cannot be misinterpreted as command flags.
- Prefer `printf '%s\n' "$msg"` over `echo` because `echo` interprets backslash escapes and flags like `-n` or `-e` inconsistently across shells.

## 2. Atomic Staging, Concurrency Locking & Static ShellCheck Verification

- Write multi-file updates into a `mktemp -d` staging directory on the same target filesystem, validate checksums or file counts, and atomically swap into place so readers never observe half-written artifacts.
- Serialize cron jobs and deployment scripts with non-blocking `flock -n` file descriptors so overlapping invocations exit cleanly instead of corrupting shared state.
- Gate every shell script in CI with `shellcheck -x --severity=warning` (or `--severity=style`) and `bash -n` syntax validation; graduate logic exceeding ~150 lines of complex JSON/data manipulation into Python or Go.
- Validate required external binaries (`command -v rsync flock sha256sum`) upfront in a single dependency check with clear remediation errors rather than failing halfway through a mutation.
- Preserve exact exit codes inside `ERR` / `EXIT` traps (`local rc=$?`) and log operational diagnostics strictly to `stderr` (`>&2`).
