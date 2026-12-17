---
name: mock-external-api
description: "Writes tests for code that depends on a third-party API without calling the real thing. Use Payment, email or AI API integrations."
---

# Test code that calls an external API

Ask for any of these that are missing before you start: module, api.

Write tests for {{module}}, which calls {{api}}. Use the existing test tools to stub the API at the HTTP boundary, cover success, timeout, rate limit (429) and malformed responses, and assert what the user sees in each case. Do not hit the real API.

Stubbing at the HTTP boundary tests your parsing and retries, not just your mocks.
