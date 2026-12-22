---
name: failing-test-first
description: "Makes the agent prove a bug with a failing test before it is allowed to change the code. Use Any bug fix you want to stay fixed."
---

# Write the failing test first

Ask for any of these that are missing before you start: file, bug.

Before changing {{file}}, write the smallest failing test that shows {{bug}}. Run it and show the failure output. Then propose the fix, apply it, and run the test again to show it passing. Do not change unrelated tests.

Keep "show the failure output" in the prompt. It stops the agent from writing a test that already passes.
