---
name: llm-eval-set
description: "Creates a small, honest test set to measure whether a prompt or model change is better. Use before changing a prompt in production."
---

# Build an evaluation set for an LLM feature

Ask for any of these that are missing before you start: feature, count.

Create an evaluation set for {{feature}}. Write {{count}} realistic inputs covering common cases, edge cases and adversarial ones, each with the expected output or grading rule. Then write a script that runs them and reports pass rate, so we can compare prompts and models.

Adversarial cases (prompt injection, empty input) catch the failures demos never show.
