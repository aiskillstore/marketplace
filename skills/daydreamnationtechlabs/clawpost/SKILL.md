---
name: clawpost
description: Publish social posts and comments from the user's own logged-in desktop Chrome through the Clawpost MCP server and the paired Clawpost Chrome extension. Use when the user asks to post to X, LinkedIn, Facebook, TikTok or Instagram, or to upload a video or Short to YouTube; to reply or comment on X, Facebook, LinkedIn, or Reddit; to send or read LinkedIn DMs; to check notifications; or to check whether a post went live.
license: MIT
compatibility: Requires network access to https://mcp.clawpost.net/mcp, a Clawpost account (clawpost.net), and the Clawpost Chrome extension paired in the user's desktop Chrome, which must be running and logged in to the target platform.
metadata:
  author: Daydream Nation Tech Labs
  version: "1.1.0"
  homepage: https://clawpost.net
---

# Clawpost Skill

Use this skill when the user wants to post to social media, upload a YouTube video or Short, comment or reply, send a LinkedIn DM, or check notifications.

## Setup

The user must have:
1. A Clawpost account at https://clawpost.net
2. The Chrome extension installed and paired
3. The MCP server connected with OAuth

## MCP Server

```json
{
  "mcpServers": {
    "clawpost": {
      "type": "http",
      "url": "https://mcp.clawpost.net/mcp"
    }
  }
}
```

## Tools (17)

- `list_platforms` - Check which platforms are available
- `create_post` - Publish a post with text and optional media, or upload a YouTube video or Short
- `create_reddit_comment` - Comment on a Reddit post or comment URL
- `create_x_reply` - Reply to any x.com status URL
- `create_linkedin_comment` - Comment on a LinkedIn post URL
- `create_linkedin_message` - Send a LinkedIn DM (20/day)
- `create_facebook_comment` - Facebook comment; `comment_id=` = threaded reply
- `reply_to_comment` - Route a reply from the target URL
- `join_facebook_group` - Join a Facebook group when the user asks (5/day); do not auto-join
- `submit_job_input` - Resume a needs_input job
- `list_replies` - List saved replies from a check
- `check_notifications` - Read notifications once in the paired browser
- `mark_reply_read` - Mark a reply seen in Clawpost only
- `cancel_post` - Cancel a queued or processing job
- `get_upload_url` - Get a signed URL for media uploads
- `get_post_status` - Check the status of a posting job
- `get_account_status` - Verify pairing and account status

## YouTube videos and Shorts

To upload a video to YouTube, call `create_post` with `platform: "youtube"`:

1. Call `get_upload_url`, upload the video file, and keep the returned URL.
2. Pass exactly one video in `mediaPaths`. `text` becomes the video description (max 5000 characters, no `<` or `>`).
3. Optionally set `platformPayload` fields:
   - `title` - string, max 100 characters. Defaults to the first line of `text`
   - `visibility` - `"PUBLIC"`, `"UNLISTED"` or `"PRIVATE"`. Default `"PUBLIC"`
   - `madeForKids` - boolean. Default `false`
4. Poll `get_post_status` to get the live video URL.

Shorts need nothing extra. YouTube automatically publishes vertical short videos as Shorts.

```json
{
  "platform": "youtube",
  "text": "Video description",
  "mediaPaths": ["<url from get_upload_url>"],
  "platformPayload": { "title": "Video title", "visibility": "PUBLIC", "madeForKids": false }
}
```

## Workflow

1. Call `get_account_status` to verify the extension is paired
2. Call `list_platforms` to see available platforms
3. Show the user the exact text, target platform and target URL, and wait for their approval
4. If posting media, call `get_upload_url` first, upload the file, then include the URL in `create_post`
5. Call the matching write tool (`create_post`, comment/reply tool, or `create_linkedin_message`)
6. Poll `get_post_status` to get the live post URL

Notifications loop: `check_notifications` → `list_replies` → `reply_to_comment` (or platform tool) → `mark_reply_read`.
