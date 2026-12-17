---
name: github-actions-workflow
description: "A CI workflow that is fast, pinned and has only the permissions it needs. Use when you set up CI for a new repo."
---

# Write a GitHub Actions workflow

Ask for any of these that are missing before you start: jobs, trigger.

Write a GitHub Actions workflow that runs {{jobs}} when {{trigger}}. Use the versions this repo already uses. Cache dependencies, cancel older runs of the same branch, and set a time limit on each job. Give the token read access only, and more only where a step needs it. Pin third-party actions to a full commit. Explain in a comment anything that is not obvious. Tell me which secrets I have to add.

Check the permissions block first. The default can be wider than you want.
