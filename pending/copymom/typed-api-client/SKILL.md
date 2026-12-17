---
name: typed-api-client
description: "A small client for the endpoints you use, with real error handling and no invented fields. Use when the official SDK is heavy or missing."
---

# Write a typed API client from docs

Ask for any of these that are missing before you start: api, endpoints, docs.

Write a small typed client for {{api}} that covers only {{endpoints}}. Work from {{docs}} and do not invent fields: if the docs do not say, mark it and ask. Add a timeout to every call, retry only reads and only on network errors or 429, and respect Retry-After. Turn API errors into one error type with the status and message. Keep the key out of logs and errors. Show one working call for each endpoint.

Paste a real response next to the docs. The two often disagree.
