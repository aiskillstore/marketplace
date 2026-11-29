---
name: soloknuckle
description: Run Soloknuckle pre-flight production hygiene checks (secret scanning, lint, typecheck, tests, and shell command firewall) before committing or pushing code.
---

# Soloknuckle Pre-Flight Hygiene

Run Soloknuckle's deterministic CLI checks before any `git commit` or `git push` to catch leaked secrets, failing gates, and destructive shell commands.

## Core Commands (No LLM Required)

- **Pre-flight gate before committing:**
  ```bash
  npx soloknuckle check --strict
  ```
  Runs lint, typecheck, test suite, and secret/PII diff scanning. Use `--fix` to attempt automatic fixes.

- **Scan staged/working diff for secrets & PII:**
  ```bash
  npx soloknuckle scan
  ```

- **Check a shell command against the firewall before running it:**
  ```bash
  npx soloknuckle intercept "<command>"
  ```

- **View 7-domain production readiness score:**
  ```bash
  npx soloknuckle score
  ```
