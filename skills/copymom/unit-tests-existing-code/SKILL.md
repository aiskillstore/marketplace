---
name: unit-tests-existing-code
description: "Adds tests that describe what untested code does today, so you can change it safely. Use before you refactor code nobody has tests for."
---

# Write unit tests for existing code

Ask for any of these that are missing before you start: file, test framework, example test.

Write unit tests for {{file}} using {{test_framework}}. Test what the code does now through its public functions, not how it does it. Cover the normal case, empty input, limits and each error path. Follow the style of {{example_test}}. Do not change the source. If you find behaviour that looks wrong, write the test for what it does now, mark it with a comment, and list it for me.

Ask it to break the source on purpose once, to prove that the new tests fail.
