---
name: bash
description: "Defensive Bash scripting standards enforcing `set -Eeuo pipefail`, `trap` cleanup handlers, strict variable quoting, null-delimited file iteration, `flock` serialization, `mktemp` staging, and ShellCheck cleanliness."
license: MIT
metadata:
  category: "Developer CLI & Shell"
  version: "2.4.0"
---

# Bash

Defensive Bash scripting standards enforcing `set -Eeuo pipefail`, `trap` cleanup handlers, strict variable quoting, null-delimited file iteration, `flock` serialization, `mktemp` staging, and ShellCheck cleanliness.

## When to Use

Apply this skill when working on tasks involving:

- Writing reliable automation scripts in Bash that survive spaces in paths, partial failures, and concurrent invocations
- Eliminating word-splitting, globbing, and `eval` injection bugs using quoted expansions and Bash arrays
- Implementing atomic directory/file swaps via `mktemp`, `trap cleanup EXIT`, and `flock` lockfile serialization
- Linting and hardening shell pipelines with `shellcheck --severity=style` and `shfmt`

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), immediately run the bundled `check-bash.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/bash/scripts/check-bash.mjs --json || node .claude/skills/bash/scripts/check-bash.mjs --json || node .cursor/skills/bash/scripts/check-bash.mjs --json
```

*(Automatically resolves whether the skill is installed at `.agents/skills/bash/scripts/check-bash.mjs`, `.claude/skills/bash/scripts/check-bash.mjs`, or `.cursor/skills/bash/scripts/check-bash.mjs`.)*

## Architecture & Implementation Rules

### 1. Strict Fail-Closed Mode, Safe Quoting & Null-Delimited Iteration
- Begin every Bash script with `#!/usr/bin/env bash`, `set -Eeuo pipefail`, and `IFS=$'\n\t'`, registering a deterministic `trap cleanup EXIT` handler that tears down temporary directories and locks on normal or abnormal termination.
- Double-quote every variable expansion (`"$var"`, `"${arr[@]}"`), store dynamic command flags inside indexed Bash arrays rather than flat strings, and never pass untrusted input to `eval` or unquoted `sh -c`.
- Iterate over arbitrary filenames strictly with null-delimited streams (`find ... -print0 | while IFS= read -r -d '' path; do ... done`) — never parse `ls` output or iterate over unquoted `$(find ...)`.

### 2. Atomic Staging, Concurrency Locking & Static ShellCheck Verification
- Write multi-file updates into a `mktemp -d` staging directory on the same target filesystem, validate checksums or file counts, and atomically swap into place so readers never observe half-written artifacts.
- Serialize cron jobs and deployment scripts with non-blocking `flock -n` file descriptors so overlapping invocations exit cleanly instead of corrupting shared state.
- Gate every shell script in CI with `shellcheck -x --severity=warning` (or `--severity=style`) and `bash -n` syntax validation; graduate logic exceeding ~150 lines of complex JSON/data manipulation into Python or Go.

### 3. Reference Pattern (`scripts/safe-atomic-sync.sh`)

```console
#!/usr/bin/env bash
set -Eeuo pipefail
IFS=$'\n\t'

readonly SCRIPT_NAME="$(basename -- "$0")"
TMP_STAGE_DIR=""
LOCK_FD=""

log() {
  printf '[%s] %s\n' "$SCRIPT_NAME" "$*" >&2
}

die() {
  log "ERROR: $*"
  exit 1
}

cleanup() {
  local rc=$?
  if [[ -n "$TMP_STAGE_DIR" && -d "$TMP_STAGE_DIR" ]]; then
    rm -rf -- "$TMP_STAGE_DIR"
  fi
  if [[ -n "$LOCK_FD" ]]; then
    flock -u "$LOCK_FD" 2>/dev/null || true
  fi
  exit "$rc"
}
trap cleanup EXIT

usage() {
  printf 'Usage: %s --source DIR --target DIR --lock FILE\n' "$SCRIPT_NAME" >&2
}

require_cmd() {
  command -v "$1" >/dev/null 2>&1 || die "missing required command: $1"
}

main() {
  local src_dir=""
  local dst_dir=""
  local lock_file=""

  while [[ $# -gt 0 ]]; do
    case "$1" in
      --source)
        [[ $# -ge 2 ]] || die "--source requires a directory path"
        src_dir="$2"
        shift 2
        ;;
      --target)
        [[ $# -ge 2 ]] || die "--target requires a directory path"
        dst_dir="$2"
        shift 2
        ;;
      --lock)
        [[ $# -ge 2 ]] || die "--lock requires a lock file path"
        lock_file="$2"
        shift 2
        ;;
      -h|--help)
        usage
        exit 0
        ;;
      *)
        usage
        die "unknown argument: $1"
        ;;
    esac
  done

  [[ -n "$src_dir" && -n "$dst_dir" && -n "$lock_file" ]] || { usage; die "missing required flags"; }
  [[ -d "$src_dir" ]] || die "source directory does not exist: $src_dir"

  require_cmd flock
  require_cmd sha256sum
  require_cmd mktemp

  mkdir -p -- "$(dirname -- "$lock_file")" "$(dirname -- "$dst_dir")"
  exec {LOCK_FD}>"$lock_file"
  flock -n "$LOCK_FD" || die "another sync instance already holds lock: $lock_file"

  local target_parent
  target_parent="$(dirname -- "$dst_dir")"
  TMP_STAGE_DIR="$(mktemp -d -- "$target_parent/.stage-sync.XXXXXX")"

  local file_count=0
  while IFS= read -r -d '' rel_path; do
    local dest_path="${TMP_STAGE_DIR}/${rel_path#./}"
    mkdir -p -- "$(dirname -- "$dest_path")"
    cp -p -- "${src_dir}/${rel_path#./}" "$dest_path"
    file_count=$((file_count + 1))
  done < <(cd -- "$src_dir" && find . -type f -print0)

  [[ "$file_count" -gt 0 ]] || die "refusing to swap empty source directory: $src_dir"

  (cd -- "$TMP_STAGE_DIR" && find . -type f -print0 | sort -z | xargs -0 sha256sum) \
    >"${TMP_STAGE_DIR}/.manifest.sha256"

  local backup_dir="${dst_dir}.prev"
  rm -rf -- "$backup_dir"
  if [[ -d "$dst_dir" ]]; then
    mv -- "$dst_dir" "$backup_dir"
  fi
  mv -- "$TMP_STAGE_DIR" "$dst_dir"
  TMP_STAGE_DIR=""
  rm -rf -- "$backup_dir"

  log "atomically synced ${file_count} file(s) into ${dst_dir}"
}

main "$@"

```

## Bash Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Bash modules, use the bundled read-only workspace inspector to inspect `scripts/safe-atomic-sync.sh`, `.gitattributes`, target `*.sh` files, and Bash architectural gates (`strictModeAndCleanupExitTrap`, `nonBlockingFlockAndMktempStaging`, `nullDelimitedFindAndSha256Manifest`, `noForInLsOrUnquotedRmRfHygiene`) before modifying files:

```console
node .agents/skills/bash/scripts/check-bash.mjs --json
```

*(If loaded from `.cursor/skills/bash` or `.claude/skills/bash`, run the corresponding `scripts/check-bash.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`bashScriptAndGitattributesReady`, `targetFilesFound`, `strictModeAndCleanupExitTrap`, `nonBlockingFlockAndMktempStaging`, `nullDelimitedFindAndSha256Manifest`, `noForInLsOrUnquotedRmRfHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `bashScriptAndGitattributesReady`, `targetFilesFound`, `strictModeAndCleanupExitTrap`, `nonBlockingFlockAndMktempStaging`, `nullDelimitedFindAndSha256Manifest`, or `noForInLsOrUnquotedRmRfHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Bash manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect script shebangs, strict-mode flags, trap cleanup logic, variable quoting, and `shellcheck` diagnostics before modifying shell automation. Run `node .agents/skills/bash/scripts/check-bash.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/bash/scripts/check-bash.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
