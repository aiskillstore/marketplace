---
name: security-review
description: "Checks a change for injection, broken access control and leaked secrets, with an exploit path for each finding. Use A new endpoint, form or file upload."
---

# Security review of a change

Ask for any of these that are missing before you start: diff, stack.

Review {{diff}} for security problems. Check injection (SQL, shell, HTML), missing authorization on new routes, IDOR where an ID comes from the request, secrets in code or logs, and unsafe deserialization. For each finding give the exploit path, the impact, and the smallest fix. The app uses {{stack}}.

Name your stack so the agent knows which protections already exist, such as an ORM that parameterises queries.
