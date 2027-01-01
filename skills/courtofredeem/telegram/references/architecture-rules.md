# Telegram — Detailed Architecture Guide (Python / Telegram Bot API Webhooks, X-Telegram-Bot-Api-Secret-Token & Idempotent Update Dispatch)

## 1. Fail-Closed Webhook Secret Auth & Idempotent Update Processing

- Register Telegram webhooks with an explicit high-entropy `secret_token` and verify the inbound `X-Telegram-Bot-Api-Secret-Token` header on every request via `hmac.compare_digest` before parsing update bodies.
- Deduplicate webhook redeliveries by `update_id` using a bounded LRU/database table so network timeouts or non-200 responses never trigger duplicate payments, commands, or outbound floods.
- Acknowledge webhook HTTP requests within seconds (`200 OK`) and dispatch slow external API or LLM tasks asynchronously so Telegram does not back off or replay the pending update queue.
- Always invoke `answerCallbackQuery` on inline-button `callback_query` updates within the 10-second client window so user Telegram clients clear the loading spinner promptly.
- Read `TELEGRAM_BOT_TOKEN` and `TELEGRAM_WEBHOOK_SECRET` strictly from environment/secret storage and configure HTTP client logging to redact `/bot<token>/` URL path segments.
- Set `allowed_updates` explicitly when calling `setWebhook` (e.g., `["message", "callback_query"]`) so your endpoint never pays bandwidth/CPU for unused channel or reaction noise.
- Verify chat membership, user allowlists, or admin roles server-side on privileged commands and inline callbacks rather than trusting hidden button `callback_data` strings.

## 2. Safe HTML Rendering, 4096-Char Chunking & Rate-Limit Pacing

- Prefer `parse_mode="HTML"` paired with `html.escape(text)` over fragile `MarkdownV2` manual escaping so arbitrary user text or code snippets never trigger `400 Bad Request: can't parse entities` failures.
- Split long outbound replies cleanly on line/word boundaries strictly under Telegram's `4096`-character `sendMessage` ceiling (`1024` characters for media captions) before dispatching.
- Keep inline keyboard `callback_data` payloads strictly `<= 64` UTF-8 bytes using opaque action tokens mapped to server state rather than serializing large JSON blobs into buttons.
- Enforce per-chat (`<= 1 msg/sec` private, `<= 20 msg/min` group) and global (`<= 30 msg/sec`) outbound queues honoring `parameters.retry_after` on HTTP `429` responses.
- Handle `403 Forbidden: bot was blocked by the user` and `400 Bad Request: chat not found` permanently by marking the chat subscription inactive rather than retrying indefinitely.
- Strip or normalize `/command@botname` suffixes in group chats before dispatching command handlers so commands behave consistently across private DMs and supergroups.
- Disable unnecessary link previews (`link_preview_options: {"is_disabled": true}`) on compact alert notifications to keep operational channels scannable.
