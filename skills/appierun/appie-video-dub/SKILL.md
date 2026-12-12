---
name: appie-video-dub
description: Dub a video into other languages via Appie.run AI Marketing Stack. Use when the user asks to dub or translate a video, add a voiceover in another language, localize a product video, add captions to a video, or check on a dub. Triggers include dub this video, translate this video into Hindi, add captions, video dubbing status.
license: MIT
---

# Appie Video Dub

## Overview

Dub a source video into other languages for the current Appie project, review the scripts, add captions and fetch the finished video URLs. Appie does not post the videos; the user publishes them. Never invent video URLs, ids or language names — only return tool results.

## Prerequisites (always run first)

This skill needs the Appie.run MCP server connected to your agent.

1. Check whether the Appie tools (e.g. `create_video_dub`, `start_video_dub`) are already available. If they are, continue.
2. If not, ask the user to connect the Appie MCP server:
   - URL: `https://appie.run/mcp` (transport: streamable HTTP)
   - Header: `Authorization: Bearer <esk_...>` (your Appie.run project API key, starting with `esk_`)
   - Setup docs for each client: https://appie.run/docs/mcp
3. New Appie.run accounts get 500 one-time signup credits. Never ask the user to paste their key into chat, and never invent one.
   Stop and wait until the tools are available before continuing.

## Tool Reference

| Step | Tool | Cost |
|---|---|---|
| List products | `list_video_dub_products` | free |
| List languages and modes | `list_video_dub_languages` | free |
| List dubs | `list_video_dubs` (optional `limit`, default 20, max 50) | free |
| Read one dub | `get_video_dub` (`id`) | free |
| Save a source video | `create_video_dub` (`product_id`, `source_video_url`, `original_language`) | free, does not start translation |
| Start dubbing | `start_video_dub` (`target_languages`, optional `translation_mode`, `caption_mode`, `caption_text`) | 350 credits per new language |
| Retry failed languages | `retry_video_dub` (`id`) | 350 credits per retried language |
| Apply captions | `apply_video_dub_caption` (`id`, optional `caption_mode`, `caption_text`) | no dubbing credits |
| Approve a script | `approve_video_dub_script` (`dub_id`, `language_id`, optional `srt_text`, `approve`) | free |
| List caption jobs | `list_video_dub_captions` (optional `limit`) | free |
| Read a caption job | `get_video_dub_caption` (`id`) | free |
| Caption existing videos | `create_video_dub_captions` (`product_id`, `caption_text` up to 300 chars, `video_urls` up to 30) | no dubbing credits |

`translation_mode` is `precision`, `speed` or `audio`. `caption_mode` is `script` or `fixed`; `caption_text` is required for a fixed caption. The source video must be a public URL; file uploads stay on the Video Dub page in Appie.

## Dub a Video — Step by Step

1. Call `list_video_dub_products` and pick the product with the user. Call `list_video_dub_languages` to confirm the language names and modes.
2. Call `create_video_dub` with `product_id`, the public `source_video_url` and `original_language`. This costs nothing.
3. Before starting, tell the user the cost: 350 credits times the number of new target languages. Wait for a clear yes.
4. Call `start_video_dub` with `target_languages` (and optional modes).
5. Poll `get_video_dub` until the languages finish. If a script needs review, show it and call `approve_video_dub_script` only after the user agrees.
6. Return the finished video URLs from `get_video_dub`. Offer `apply_video_dub_caption` if the user wants captions.

## Error Handling & Edge Cases

- `insufficient_credits` → tell the user the `required` and `available` amounts and stop. Do not retry.
- A language failed with no output video → offer `retry_video_dub` and state the 350 credits per language cost first.
- `app_not_allowed` → the key's owner can't use the Video Dub app; ask a project owner or admin.
- Tool not found → confirm the Appie MCP server is connected at `https://appie.run/mcp` with a valid `Authorization: Bearer <esk_...>` header (see https://appie.run/docs/mcp).
- Never start or retry a dub without telling the user the credit cost first.

## Response Style

- Be concise. Lead with the dub id and status, then the finished URLs.
- Always mention the credit cost when starting or retrying.
- Keep ids so the user can ask for status later.
