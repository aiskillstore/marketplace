---
name: add-useful-logging
description: "Adds a few structured log lines that answer what failed, for whom and why. Use after an incident where the logs said nothing useful."
---

# Add logging that helps at 3 a.m.

Ask for any of these that are missing before you start: flow, logger file, private fields.

Add logging to {{flow}} so that someone who did not write it can find out why it failed. Log the start, each decision that changes the outcome, each call to another system with how long it took, and the result. Use the logger in {{logger_file}} with structured fields and a request id. Never log {{private_fields}}. Do not log inside tight loops. Finish with three example searches that answer real questions.

Write the question first: "which customers failed at step 2 yesterday?" Then log what answers it.
