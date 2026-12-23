---
name: kerox-models
description: Choose a live Kerox image or video model and implement estimates, safe retries and task handling for a new integration.
---

# Choose a model and track one generation

Start with the intended output and any reference files. At `https://api.kerox.ai`, check `GET /v1/models` for a live model. Try Seedream for images and edits, Seedance for video, or Wan for an alternative image or video workflow. Check the exact variant before promising a duration, resolution, reference type or audio track.

Read `GET /v1/models/{id}` using the full ID, including the slash. Build `input` from `unified.input_schema`. Omit `format`. For example, validate this mock square image request against the current schema before using it.

```json
{
  "model": "bytedance/seedream-4.0",
  "input": { "prompt": "A blue porcelain cup", "aspect_ratio": "1:1", "resolution": "2K" }
}
```

1. Keep `KEROX_API_KEY` server-side. Never request a pasted key or log authorization headers. With authorization, use bearer authentication and send the body as JSON to `POST /v1/estimate`. This creates no task or hold. Report the account quote (`amount` in USD) and `exact`. If false, explain that final cost depends on usage. Re-estimate any change. Stop on a missing key, a failed estimate or unconfirmed cost.
2. Only after approval, persist the body, time and a fresh `Idempotency-Key` before sending `POST /v1/tasks`. Submission reserves the estimate. On a lost response within 24 hours, retry with the same account, endpoint, key and identical body, including any `auto_fix` setting. On HTTP 409 reconcile the original request. After 24 hours check `GET /v1/tasks` before considering another submission.
3. Save the returned `id`. Poll `GET /v1/tasks/{id}` with backoff while `processing`. Respect `Retry-After`. Stop polling after ten minutes and return the ID for resumption. A local deadline or network error does not cancel the task or release funds.
4. On `succeeded`, settlement follows actual usage. Save files from `outputs[].url` before `expires_at`. On `failed`, including a server-side task timeout, the full hold returns to the Kerox balance. This does not refund a top-up to a card. Report `error.code`, correct invalid inputs and get approval for a new attempt with a new key.

See the [quickstart](https://kerox.ai/docs/quickstart.md) and [retry rules](https://kerox.ai/docs/idempotency-limits.md).
