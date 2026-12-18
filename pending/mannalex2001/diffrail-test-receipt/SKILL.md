---
name: diffrail-test-receipt
description: Evaluate whether a recorded test result covers a specific build or commit during a coding-agent handoff. Use for a quick comparison of one check with its expected revision.
---

# Match a test receipt to a build

Identify the check, target revision, and supplied run record. Preserve the source of each value. The target must come from the requested handoff or an independently identified build. Copying it from the test record would make the comparison meaningless.

- Match the check name, configuration and target environment first. A browser smoke test cannot substitute for a named checkout test. Mark a missing matching record MISSING.
- Treat branch names, timestamps, unverified hash prefixes and a dirty working tree with only a base commit as UNKNOWN for revision coverage. An immutable build identifier or full commit for a clean build can be compared directly. Keep incompatible identifier types separate.
- When both identifiers are comparable and differ, report STALE and preserve the recorded outcome. A stale failure is historical evidence worth reviewing.
- When they match, keep the recorded PASS, FAIL, SKIP or UNKNOWN. Missing output or a zero exit code from a wrapper alone does not establish that the named test passed.
- If two comparable runs disagree on the same target, report the conflict and both sources. Do not silently choose the passing run.

Return one line with the target, recorded revision, recorded outcome and coverage, followed by the smallest useful next check. Record what the evidence supports without granting approval or rerunning anything unless requested.
