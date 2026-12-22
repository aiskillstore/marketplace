---
name: dockerfile-review
description: "Makes a container image smaller, faster to build and safer to run. Use Slow CI builds."
---

# Review a Dockerfile

Ask for any of these that are missing before you start: dockerfile.

Review {{dockerfile}} for image size, build speed and security. Check base image choice, layer order and caching, multi-stage builds, running as non-root, secrets in layers, and pinned versions. Propose a revised Dockerfile and the expected size change.

Ordering layers from least to most frequently changed is the biggest build-speed win.
