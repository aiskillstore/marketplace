---
name: kerox
description: Integrate Kerox image and video generation into an app or use Kerox MCP to estimate, submit, and track generation tasks.
---

# Kerox

Use the REST API at `https://api.kerox.ai/v1` when writing application code. Use the remote MCP at `https://api.kerox.ai/mcp` when operating Kerox from an MCP client. Use `Authorization: Bearer $KEROX_API_KEY` for authenticated requests. Keep the key in a server-side environment variable. REST model discovery also works anonymously and returns public pricing.

If the MCP server is missing, use the bundled [mcp.json](mcp.json) as a client configuration template. See the [MCP setup guide](https://kerox.ai/docs/mcp.md).

## Generate an image or video

| Step | REST | MCP |
| --- | --- | --- |
| Find a published model with status `live` | `GET /v1/models` | `list_models` |
| Read the current model schema | `GET /v1/models/{id}` | `get_model_schema` with `model` |
| Estimate the charge | `POST /v1/estimate` | `estimate` |
| Submit the generation | `POST /v1/tasks` | `create_task` |
| Read status and outputs | `GET /v1/tasks/{id}` | `get_task` with `id` |

1. Build the payload with `model` and `input` from the model's live `unified.input_schema`. This unified format is the default: the same names across models (`prompt`, `images`, `aspect_ratio`, `resolution`, `duration`) plus every model-specific parameter under the maker's name. Do not send `format`. Only when reusing a request written for the maker's own API, send `format: "native"` and follow `input_schema` instead.
2. Estimate with the exact model, input, and format you intend to submit. The returned `amount` in USD is the amount reserved at submission. If `exact` is false, the final charge can differ. Check available funds via `GET /v1/account` or `get_balance` when needed. Before an agent submits a live generation, confirm the cost is covered by the user's authorization.
3. Assign one unique idempotency key per intended task. Send it as the `Idempotency-Key` HTTP header or MCP `idempotency_key`. Within the 24-hour window, retry an ambiguous submission with the same key and payload. A conflict means the key was used with a different payload. After the window, reconcile task history before resubmitting.
4. Submitting returns at once with `status: "processing"`. Save the task ID and poll `GET /v1/tasks/{id}` (or `get_task`) with bounded backoff until the status is `succeeded` or `failed`; a submitted task always ends in one of the two and cannot be canceled. Or pass `webhook_url` at submission to get the same task object pushed once when it ends.
5. On success, read `outputs`: an array with one entry per file (`type` image, video or audio, `url`, `content_type`, dimensions), the main result first. Persist files you need before `expires_at`. On failure, `error.code` says what to do: `content_violation` and `invalid_input` need a changed request, `input_fetch_failed` a reachable file URL, `timeout` and `generation_failed` can be retried as is. Failed tasks are refunded in full.

## References

- Use the [quickstart](https://kerox.ai/docs/quickstart.md) for REST examples and the [OpenAPI schema](https://api.kerox.ai/openapi.json) for request and response types.
- For reference files, follow the [upload guide](https://kerox.ai/docs/files.md). With MCP, call `upload_file`, PUT the bytes to `upload_url` with `upload_headers`, then use the returned `url` in the model input.
- For callbacks, follow the [webhook guide](https://kerox.ai/docs/webhooks.md) to verify Standard Webhooks signatures over the raw request body and deduplicate deliveries by `webhook-id`.
- For HTTP failures, branch on `error.code` (one of eight); `error.message` says which case it was. Keep the `x-request-id` response header for support. Honor `Retry-After` on HTTP 429 when present. See the [error catalog](https://kerox.ai/docs/errors.md).
