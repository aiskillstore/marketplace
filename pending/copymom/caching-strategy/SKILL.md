---
name: caching-strategy
description: "Decides what to cache, where, for how long and how to invalidate it. Use Slow pages under load."
---

# Design a caching strategy

Ask for any of these that are missing before you start: feature.

Design caching for {{feature}}. For each piece of data, decide where to cache (browser, CDN, server memory, database), how long, the cache key, and how it is invalidated when data changes. Call out anything that must never be cached, such as private user data.

Listing what must never be cached prevents the worst caching bug: showing one user another user's data.
