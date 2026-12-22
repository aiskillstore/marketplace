---
name: strict-code-review
description: "A senior-reviewer pass over a diff that ranks real bugs above style and asks for proof. Use before you merge a pull request you wrote with an agent."
---

# Strict code review

Ask for any of these that are missing before you start: diff, module.

Review {{diff}} as a strict senior reviewer. Focus on {{module}}. List bugs first, each with a concrete failing input and the line it breaks, then risks, then nits. Do not report anything you cannot point to in the code, and say what you could not verify.

Ask for a failing input with every bug. It filters out guesses and makes each finding easy to check.
