---
name: review-error-handling
description: "Hunts swallowed exceptions, missing awaits, partial writes and errors users never see. Use Code that talks to networks, files or databases."
---

# Review error handling

Ask for any of these that are missing before you start: target.

Review {{target}} only for error handling. Find swallowed exceptions, missing awaits, errors logged but then ignored, retries without limits, partial writes without rollback, and failures the user never sees. For each, describe the failure scenario and the fix.

Asking for a failure scenario per finding forces concrete, checkable results.
