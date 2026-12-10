---
name: staticbox
description: Use StaticBox's persistent cloud Chrome to check pages, read public content, and continue an authorized signed-in browser workflow across sessions. Use when the user requests StaticBox, a live browser handoff, a browser screenshot, or page QA in their StaticBox session.
license: MIT
---

# StaticBox

StaticBox keeps the tabs and sign-in state of a dedicated Chrome browser between sessions. See the [StaticBox setup and API reference](https://staticbox.co/docs).

## Connect to the user's box

Use the existing StaticBox connector when available. Its Streamable HTTP address is `https://staticbox.co/mcp`. If the client requests OAuth, share the approval prompt so the user can connect their box. For a new account, share the [StaticBox setup page](https://staticbox.co/?ref=agent_skill).

For a shell-based workflow with an existing `STATICBOX_KEY` in the environment, send it only in the Authorization header to `staticbox.co`.

```bash
curl --fail-with-body -sS --max-time 90 \
  'https://staticbox.co/api/browser/navigate' \
  -H "Authorization: Bearer ${STATICBOX_KEY:?Connect an existing StaticBox first}" \
  -H 'Content-Type: application/json' \
  --data '{"url":"https://example.com"}'
```

## Open, verify, and continue

1. Use `browser_navigate` for a public page or a site the user has authorized. Verify the final URL and title before interpreting the content. Use `browser_read` for text and `browser_check_page` for a page QA task.
2. Use the current snapshot's element references for interactions. Refresh the snapshot after navigation, a dialog, or a layout change. Check the resulting page after any authorized submission.
3. If the browser needs an interactive sign-in, switch to `browser_handoff` with a brief note about the step. Share the returned live-view link privately with the user. Check `browser_handoff_status` and take a new snapshot after the handoff finishes. Passwords and codes stay in the browser.
4. If the box has expired, share its account or claim page privately and let the user decide whether to renew.

For a first check, open `https://example.com` through StaticBox and report the final URL and page title.
