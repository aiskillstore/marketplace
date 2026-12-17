---
name: fix-bug-smallest-change
description: "Finds the cause first, then fixes only that, with a test that fails without the fix. Use when an agent turns a one-line fix into a rewrite."
---

# Fix a bug with the smallest change

Ask for any of these that are missing before you start: bug, expected.

Fix this bug: {{bug}}. Expected: {{expected}}. First reproduce it and tell me the cause in one or two sentences, with the line where it goes wrong. Then make the smallest change that fixes the cause, not the symptom. Add a test that fails without your change. Do not rename, reformat or improve anything else. List other places that have the same mistake, but do not change them.

Ask for the cause before the fix. If the explanation sounds vague, the fix will be a guess.
