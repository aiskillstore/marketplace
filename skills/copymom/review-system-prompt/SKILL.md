---
name: review-system-prompt
description: "Finds contradictions, gaps and wasted words in a system prompt, with a test for each. Use when a prompt has been patched for months."
---

# Review a system prompt

Ask for any of these that are missing before you start: prompt, purpose.

Review this system prompt: {{prompt}}. It is used for {{purpose}}. Find instructions that contradict each other, rules a user could read two ways, cases it does not cover, and text that changes nothing. For each problem, give a user message that would show it. Then write a shorter version that keeps every rule that matters, and list what you removed. Do not add new rules without telling me.

Keep the test messages. Run them again every time you touch the prompt.
