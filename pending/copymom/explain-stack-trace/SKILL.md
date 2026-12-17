---
name: explain-stack-trace
description: "Turns an error and stack trace into a plain explanation, the likely line, and a way to confirm it. Use An unfamiliar error in logs or CI."
---

# Explain a stack trace

Ask for any of these that are missing before you start: service, trace.

Explain this error from {{service}} in plain words: {{trace}}. Point to the most likely line in our code (not library code), explain why it fails, and give one quick way to confirm the cause before changing anything.

Ask for "our code, not library code". Traces from frameworks often bury the real line.
