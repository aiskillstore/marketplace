---
name: ci-failure-triage
description: "Reads a failing CI log, finds the first real error and says whether it is the code, a flake or the environment. Use A red build on a pull request."
---

# Triage a CI failure

Ask for any of these that are missing before you start: pipeline, log.

Here is a failing CI log from {{pipeline}}: {{log}}. Find the first real error (not the cascade after it), say whether it is caused by the code change, a flaky test or the CI environment, and give the smallest next step to fix or confirm it.

The first error is usually the cause. Everything after it is often noise.
