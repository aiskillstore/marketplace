---
name: rate-limiting
description: "Protects an endpoint from abuse with sensible limits and clear responses. Use Login, sign-up and password-reset endpoints."
---

# Add rate limiting to an endpoint

Ask for any of these that are missing before you start: endpoint, tool, usage.

Add rate limiting to {{endpoint}} using {{tool}}. Choose limits per user and per IP that fit {{usage}}, return 429 with a Retry-After header, avoid locking out users behind shared IPs, and add tests. Explain the chosen numbers.

Asking for an explanation of the numbers stops arbitrary limits that hurt real users.
