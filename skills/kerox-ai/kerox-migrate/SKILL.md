---
name: kerox-migrate
description: Convert existing image generation requests to Kerox. Use when porting input fields, polling and output handling from another API.
---

# Port a generation request to Kerox

Work from a redacted request and its model version. Start offline. Return a proposed body, a list of unmapped options and a mock response test. Keep credentials out of examples. Never send an old API key to Kerox or run a paid comparison as part of migration.

## Map one square Seedream 4.0 image

These mock source inputs describe the same intent. Use the row matching the caller's API. The mappings are specific to this model and size.

| Source | Original JSON | Conversion and limits |
| --- | --- | --- |
| fal | `{"prompt":"A blue porcelain cup","image_size":{"width":2048,"height":2048},"num_images":1}` | Convert the dimensions to a ratio and resolution tier. Separate runs via `num_images` differ from a sequence of related images. Confirm count and budget before splitting calls. |
| Replicate | `{"input":{"prompt":"A blue porcelain cup","size":"2K","aspect_ratio":"1:1"}}` | Unwrap `input`, rename `size` to `resolution` and keep the explicit ratio. For edits check `image_input` against `images` and preserve reference order. Resolve `match_input_image` and custom sizes before converting. |
| WaveSpeed | `{"prompt":"A blue porcelain cup","size":"2048*2048","enable_sync_mode":false}` | Parse width and height around `*`. Replace sync and base64 output flags with polling and file download. Flag any client that requires inline data. |

Use this target body for each example. A tier and ratio do not guarantee identical pixels or identical output across services.

```json
{
  "model": "bytedance/seedream-4.0",
  "input": { "prompt": "A blue porcelain cup", "aspect_ratio": "1:1", "resolution": "2K" }
}
```

- Confirm the target is live and validate against `GET https://api.kerox.ai/v1/models/bytedance/seedream-4.0` → `unified.input_schema`. Omit `format`. Never forward wrapper fields, prediction IDs, callbacks or unsupported settings. Ask before changing models or dropping a requested behavior.
- Mock a submission returning `{"id":"mock-1","status":"processing"}`. Use that ID with `GET /v1/tasks/{id}`. Mock `succeeded` with `outputs: [{ "url": "https://example.invalid/cup.png" }]` and assert the client reads the URL. Mock `failed` and assert it reports `error.code` without downloading or resubmitting. Stop polling at a deadline and retain the ID.
- For a live integration use a server-side `KEROX_API_KEY` and [estimate first](https://kerox.ai/docs/quickstart.md). Only submit after cost approval. Persist one `Idempotency-Key` per task and reuse it with the identical body for ambiguous retries within 24 hours.
