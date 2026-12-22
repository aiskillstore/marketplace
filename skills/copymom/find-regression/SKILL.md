---
name: find-regression
description: "Narrows down which change caused a regression using the history, then confirms it. Use \"It worked last week\"."
---

# Find what broke it

Ask for any of these that are missing before you start: behaviour, good ref.

{{behaviour}} worked at {{good_ref}} and is broken now. Narrow down the change that caused it: list candidate commits that touch the related code, suggest a git bisect plan with a quick check command, and once found, explain why that change broke it.

A fast, scriptable check makes git bisect run itself. Ask the agent to write one.
