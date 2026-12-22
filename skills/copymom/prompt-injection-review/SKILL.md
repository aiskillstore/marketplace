---
name: prompt-injection-review
description: "Checks an LLM feature for prompt injection and data leaks before users find them. Use AI features that read emails, web pages or uploads."
---

# Review an AI feature for prompt injection

Ask for any of these that are missing before you start: feature.

Review {{feature}} for prompt injection. Identify every place untrusted text reaches the model, what tools or data the model can use, and what an attacker could make it do. Write five attack inputs, the expected safe behaviour, and the smallest changes to contain each risk.

Limiting what the model can do matters more than trying to filter every malicious input.
