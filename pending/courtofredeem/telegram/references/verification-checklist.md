# Telegram — Pre-Release Verification Checklist

## 1. Configuration & Baseline Gates

- [ ] Inbound webhook checks `X-Telegram-Bot-Api-Secret-Token` via `hmac.compare_digest` using `TELEGRAM_WEBHOOK_SECRET` from env.
- [ ] Every processed `update_id` records in a bounded deduplication cache or unique DB index to ignore replays idempotently.
- [ ] Dynamic text sent with `parse_mode="HTML"` passes through `html.escape` and chunks strictly under `4096` characters.
- [ ] All `callback_query` updates emit an `answerCallbackQuery` payload and keep `callback_data <= 64` UTF-8 bytes.
- [ ] Bot API URLs containing `TELEGRAM_BOT_TOKEN` are redacted from structured logs and error trackers.

## 2. Runtime & Reliability Verification

- [ ] Webhook requests with missing or mismatched secret tokens return HTTP `403` without executing any command handler.
- [ ] Replaying an identical `update_id` returns HTTP `200` with an empty action list and zero duplicate outbound messages.
- [ ] A 9,000-character message containing `<script>&` splits cleanly into `<= 4096`-char escaped HTML chunks without parse errors.
