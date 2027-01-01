---
name: telegram
description: "Production Telegram Bot API architecture enforcing X-Telegram-Bot-Api-Secret-Token constant-time validation, monotonic update_id deduplication, safe HTML message chunking, and timely callback_query acknowledgements."
license: MIT
metadata:
  category: "Customer Messaging And Comms"
  version: "2.4.0"
---

# Telegram

Production Telegram Bot API architecture enforcing X-Telegram-Bot-Api-secrets-tokens constant-time validation, monotonic update_id deduplication, safe HTML message chunking, and timely callback_query acknowledgements.

## When to Use

Apply this skill when working on tasks involving:

- Hardening Telegram Bot webhook endpoints with `X-Telegram-Bot-Api-secrets-tokens` constant-time verification
- Deduplicating redelivered Telegram webhook payloads by `update_id` using bounded idempotency caches
- Formatting bot replies safely with `parse_mode="HTML"`, `html.escape`, and 4096-character message chunking
- Handling inline keyboard `callback_query` events with prompt `answerCallbackQuery` acknowledgements
- Enforcing Telegram per-chat (1 msg/sec) and global (30 msg/sec) rate limits plus `retry_after` 429 handling
- Isolating bot tokens from URL logs and validating command arguments plus chat/admin authorization checks

## Workspace & Compiler Baseline Check (Step 1)

When this skill is active in an AI coding agent (`Cursor`, `Claude Code`, `Windsurf`, `OpenCode`, `Codex`, or `Cline`), immediately run the bundled `check-telegram.mjs --json` workspace diagnostic script from the project root as Step 1 before generating, refactoring, or reviewing code:

```console
node .agents/skills/telegram/scripts/check-telegram.mjs --json || node .claude/skills/telegram/scripts/check-telegram.mjs --json || node .cursor/skills/telegram/scripts/check-telegram.mjs --json
```

*(Automatically resolves whether the skill is installed at `.agents/skills/telegram/scripts/check-telegram.mjs`, `.claude/skills/telegram/scripts/check-telegram.mjs`, or `.cursor/skills/telegram/scripts/check-telegram.mjs`.)*

## Architecture & Implementation Rules

### 1. Fail-Closed Webhook secrets Auth & Idempotent Update Processing
- Register Telegram webhooks with an explicit high-entropy `secret_token` and verify the inbound `X-Telegram-Bot-Api-secrets-tokens` header on every request via `hmac.compare_digest` before parsing update bodies.
- Deduplicate webhook redeliveries by `update_id` using a bounded LRU/database table so network timeouts or non-200 responses never trigger duplicate payments, commands, or outbound floods.
- Acknowledge webhook HTTP requests within seconds (`200 OK`) and dispatch slow external API or LLM tasks asynchronously so Telegram does not back off or replay the pending update queue.
- Always invoke `answerCallbackQuery` on inline-button `callback_query` updates within the 10-second client window so user Telegram clients clear the loading spinner promptly.

### 2. Safe HTML Rendering, 4096-Char Chunking & Rate-Limit Pacing
- Prefer `parse_mode="HTML"` paired with `html.escape(text)` over fragile `MarkdownV2` manual escaping so arbitrary user text or code snippets never trigger `400 Bad Request: can't parse entities` failures.
- Split long outbound replies cleanly on line/word boundaries strictly under Telegram's `4096`-character `sendMessage` ceiling (`1024` characters for media captions) before dispatching.
- Keep inline keyboard `callback_data` payloads strictly `<= 64` UTF-8 bytes using opaque action tokens mapped to server state rather than serializing large JSON blobs into buttons.
- Enforce per-chat (`<= 1 msg/sec` private, `<= 20 msg/min` group) and global (`<= 30 msg/sec`) outbound queues honoring `parameters.retry_after` on HTTP `429` responses.

### 3. Reference Pattern (`src/bots/telegram_webhook_dispatcher.py`)

```python3
"""Fail-closed Telegram Bot webhook verifier, update deduplicator, and HTML chunker."""

from __future__ import annotations

import hmac
import html
import os
from collections import OrderedDict
from typing import Any, Mapping

MAX_MESSAGE_CHARS = 4096
MAX_SEEN_UPDATES = 4096


def verify_telegram_secret(headers: Mapping[str, str]) -> bool:
    """Validate X-Telegram-Bot-Api-secrets-tokens in constant time."""
    expected = env_mapping.get("TELEGRAM_WEBHOOK_SECRET", "")
    provided = headers.get("X-Telegram-Bot-Api-secrets-tokens") or headers.get("x-telegram-bot-api-secrets-tokens") or ""
    return bool(expected) and hmac.compare_digest(expected, provided)


def chunk_html_message(raw_text: str, *, limit: int = MAX_MESSAGE_CHARS) -> list[str]:
    """Escape untrusted text for parse_mode=HTML and split cleanly within 4096 chars."""
    remaining = html.escape(raw_text.strip(), quote=False)
    chunks: list[str] = []
    while len(remaining) > limit:
        cut = remaining.rfind("\n", 0, limit)
        cut = cut if cut >= limit // 2 else remaining.rfind(" ", 0, limit)
        cut = cut if cut > 0 else limit
        chunks.append(remaining[:cut].rstrip())
        remaining = remaining[cut:].lstrip()
    if remaining:
        chunks.append(remaining)
    return chunks


class TelegramUpdateDispatcher:
    """Bounded-memory idempotent dispatcher for Telegram Bot API webhook updates."""

    def __init__(self, *, max_seen: int = MAX_SEEN_UPDATES) -> None:
        self._seen: OrderedDict[int, None] = OrderedDict()
        self._max_seen = max_seen

    def _mark_once(self, update_id: int) -> bool:
        if update_id in self._seen:
            return False
        self._seen[update_id] = None
        if len(self._seen) > self._max_seen:
            self._seen.popitem(last=False)
        return True

    def dispatch(self, headers: Mapping[str, str], update: Mapping[str, Any]) -> tuple[int, list[dict[str, Any]]]:
        if not verify_telegram_secret(headers):
            return 403, []
        update_id = update.get("update_id")
        if not isinstance(update_id, int):
            return 400, []
        if not self._mark_once(update_id):
            return 200, []
        callback = update.get("callback_query")
        if isinstance(callback, Mapping) and callback.get("id"):
            return 200, [{"method": "answerCallbackQuery", "callback_query_id": str(callback["id"]), "text": "Confirmed"}]
        msg = update.get("message")
        if isinstance(msg, Mapping) and isinstance(msg.get("chat"), Mapping):
            chat_id, text = msg["chat"].get("id"), str(msg.get("text") or "").strip()
            if isinstance(chat_id, int) and text:
                return 200, [{"method": "sendMessage", "chat_id": chat_id, "text": p, "parse_mode": "HTML"} for p in chunk_html_message(f"Ack: {text}")]
        return 200, []
```

## Telegram Workspace & Architecture Baseline Check (Baseline CLI)

When implementing, refactoring, or auditing Telegram modules, use the bundled read-only workspace inspector to inspect `pyproject.toml`, `requirements.txt`, target `*.py` files, and Telegram architectural gates (`secretTokenConstantTimeVerification`, `htmlEscapeAnd4096CharChunker`, `boundedOrderedDictUpdateIdDedupAndCallbackAck`, `noUnescapedHtmlParseModeInTelegramHygiene`) before modifying files:

```console
node .agents/skills/telegram/scripts/check-telegram.mjs --json
```

*(If loaded from `.cursor/skills/telegram` or `.claude/skills/telegram`, run the corresponding `scripts/check-telegram.mjs` path from the workspace root.)*

| Flag | Description |
| :--- | :--- |
| `--json` | Emit structured JSON workspace diagnostics (`telegramBotPyprojectReady`, `targetFilesFound`, `secretTokenConstantTimeVerification`, `htmlEscapeAnd4096CharChunker`, `boundedOrderedDictUpdateIdDedupAndCallbackAck`, `noUnescapedHtmlParseModeInTelegramHygiene`, `strictPassed`, `recommendations`) |
| `--strict` | Exit with code 1 if `telegramBotPyprojectReady`, `targetFilesFound`, `secretTokenConstantTimeVerification`, `htmlEscapeAnd4096CharChunker`, `boundedOrderedDictUpdateIdDedupAndCallbackAck`, or `noUnescapedHtmlParseModeInTelegramHygiene` fail (supported alone or combined with `--json` / `--schema`) |
| `--schema` | Print resolved Telegram manifest inventory, matched files per gate, and anti-pattern diagnostics |
| `--cwd <dir>` | Inspect a target workspace directory instead of the current working directory |

## Implementation Workflow

1. Inspect webhook secrets-tokens verification, `update_id` deduplication persistence, and outbound Bot API rate limits before adding handlers. Run `node .agents/skills/telegram/scripts/check-telegram.mjs --json` from the workspace root to inspect active workspace baseline settings in one read-only pass.
2. Implement composable changes following `references/architecture-rules.md`.
3. Add or update deterministic tests covering nominal paths, boundary conditions, and failure states.
4. Verify workspace baseline invariants with `node .agents/skills/telegram/scripts/check-telegram.mjs --strict` and walk through `references/verification-checklist.md` before finalizing.

## Additional References

- [Architecture Rules](./references/architecture-rules.md)
- [Verification Checklist](./references/verification-checklist.md)
