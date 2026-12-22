---
name: safe-webhook-handler
description: "Handles webhooks that arrive twice, late, out of order or from someone else. Use when you connect payments."
---

# Write a safe webhook handler

Ask for any of these that are missing before you start: provider, events.

Write a webhook handler for {{provider}} that handles {{events}}. Check the signature on the raw body before you parse it, and reject old timestamps. Store each event id so that a repeat does nothing. Events can arrive out of order and several at once, so never let an older event overwrite a newer state, and make the state change in one transaction. Answer quickly and do slow work after. Add tests for a bad signature, a repeat, an old event and two events at the same time.

Send the same event twice at the same moment in a test. That is where most handlers break.
