---
name: kunavo
description: >-
  Use the Kunavo AI gateway: list its models with live prices, ask another text
  model for an answer, generate or edit images, make video clips and music,
  and check what an API key can still spend and what it has spent. Works
  through the Kunavo MCP tools when they are present, and with curl and
  KUNAVO_API_KEY when they are not. Use it when the user says things like
  "generate an image / a video / a song with Kunavo", "which Kunavo model is
  cheapest for this", "what does this model cost on Kunavo", "ask another
  model through Kunavo", "how much have I spent on Kunavo", "how much is left
  on my Kunavo balance", or names a model that Kunavo serves and wants it
  called.
license: MIT
compatibility: >-
  Needs a Kunavo API key (https://kunavo.com/app/keys). Uses the Kunavo MCP
  server (npx -y kunavo-mcp) when it is connected; otherwise a shell with curl.
metadata:
  author: Kunavo
  homepage: https://kunavo.com
  version: "0.1.0"
---

# Kunavo

Kunavo is an AI API gateway: text, image, video and music models from several
providers behind one API key and one prepaid balance. The API is at
`https://api.kunavo.com/v1` and is OpenAI-compatible; keys start with `sk-kn-`.

There are two ways to act, and the rules below hold for both.

- **The Kunavo MCP tools**, when the Kunavo MCP server is connected: `list_models`,
  `chat`, `generate_image`, `edit_image`, `generate_video`, `generate_music`,
  `get_task`, `get_balance` and `get_usage`. Prefer these. In Claude Code they appear with the
  server's prefix in front of these names.
- **curl**, when the tools are not there but a shell is and `KUNAVO_API_KEY` is
  set. Every call is written out in [references/api.md](references/api.md).

If neither is available, say so and point the user at
https://kunavo.com/docs/quickstart. Never ask the user to paste an API key into
the conversation: it belongs in the plugin's setting or in the environment.

## Rules

1. **Read the catalog first.** Call `list_models` (or `GET /v1/models`) before
   anything that names a model, and take the model's id from it. The list is
   what the key can call at this moment: a model that is switched off or paused
   is not in it. Do not use a model id from memory, from this file, or from an
   older conversation.
2. **Match the model to the tool, and the request to the model.** Each model
   has an `endpoint`: `chat` → `chat`, `image` → `generate_image`,
   `image_edit` → `edit_image`, `video` → `generate_video`, `audio_music` →
   `generate_music`. A model on one endpoint is refused on another. Each model
   also lists its `capabilities`: send a source image, several images, a mask,
   or first and last frames only to a model that lists the capability for it,
   and no more images or references than its `max_input_images` or
   `max_reference_images`. The API refuses a request that brings what the
   model does not take, with a 400 that names the field; nothing is made or
   charged, and the request can be sent again to a model that takes it.
3. **Say the listed price before spending much.** Everything except
   `list_models`, `get_balance`, `get_task` and `get_usage` is charged to the
   user's balance. For video, and for anything the user did not ask for
   outright, state the model, the tier and its listed price first (per video,
   or per second times the seconds) and let the user confirm. A model priced
   by tier lists every tier with its price under `tiers`: send one of those
   ids in the field `tiers.parameter` names (`resolution` or
   `rendering_speed`); a request that names none gets `tiers.default`, which
   is not always the cheapest. A video model priced per second lists the
   lengths it takes under `duration_seconds`. Call it the listed price, not
   the cost: what a request was actually charged is what `get_usage` reports
   afterwards (it can be more than the listed price), and that is the figure
   to give the user once the work is done.
4. **One submit per result.** Images, video and music are generated as tasks.
   A submit returns a task id (`img_…`, `vid_…`, `msc_…`); read it with
   `get_task` every few seconds until its status is `completed` or `failed`.
   Do not submit again while a task is `queued` or `in_progress`: a second
   submit is a second generation and a second charge. A task can be read for
   at least 30 days, so a lost wait is recovered with its id.
5. **Know what a failure means before trying again.**
   - A refusal (a 4xx answer) made nothing and cost nothing. Fix the request
     first.
   - A task that ends `failed` is not charged. Change the request before
     sending it again, unless its error is `upstream_unconfirmed`: the
     model's provider never confirmed it, and the same request can be sent
     again, with a new `idempotency_key`.
   - A submit that got no answer, or a 5xx, may have been received all the
     same. For an image as for a video or a song, send it again with the same
     arguments and the **same** `idempotency_key` (the tool's answer gives
     it): the API returns the task it made, if it made one, and starts one
     only if it did not. Without the key, a second submit may be a second
     image, video or song, and `get_usage` cannot tell which it was: it only
     counts an image once it is finished, as one more request of that model
     in that hour.
   - Use a new key for every new request. A key stands for one request and
     goes on answering with the task it started, a failed one included; sent
     with another prompt, other options, another model or another tool, it is
     refused.
   - A chat call the API answers with its own error is not billed and can be
     sent again after a short wait. One that got no answer may still have
     been answered, and charged.
   - A tool says which of these it is: "nothing was sent", a refusal, or "it
     is not known whether". Go by what it says, not by the fact that it
     failed.
6. **Stop on 402.** It means the balance is too low or a spend limit was hit.
   Show the user the amounts and the top-up link the answer carries (a
   refusal for a limit carries no amounts: its message says which limit it
   was, and `get_balance` shows what is left under each), and do not retry
   unless it says an auto-recharge is in progress. **Check the balance before
   an expensive request**: `get_balance` says what the key can spend right
   now. A request is refused when its estimate is more than `available_usd`
   (with auto-recharge on, the wallet may first be refilled, a charge to the
   saved payment method, but only when its balance is under the threshold the
   account's owner set), or more than the `remaining_usd` of a monthly limit,
   which counts settled spend only and which the API judges on a count of its
   own up to a minute old: near a limit a request under `remaining_usd` can be
   refused, or one over it admitted by as much as was charged in the last
   minute, so treat it as approximate.
7. **Usage is not the balance.** `get_usage` reports what this API key has
   used; `get_balance` is the balance.

## With the MCP tools

| To do this | Call |
| --- | --- |
| See what can be called, what each model takes and its listed price | `list_models` (filter with `endpoint` or `search`) |
| Get an answer from a text model | `chat` with `model`, `prompt`, optional `system` and `max_tokens` |
| Make an image from a prompt | `generate_image` with `model`, `prompt`, optional `size` (`"1536x1024"` or `"16:9"`), a tier (`resolution` or `rendering_speed`, one of the ids the model lists), `idempotency_key` |
| Change an image, or combine several | `edit_image` with `model`, `prompt`, `images` (URLs, or local file paths when the server runs on this machine), optional `mask`, `size`, `resolution` or `rendering_speed`, `idempotency_key` |
| Make a video | `generate_video` with `model`, `prompt`, optional `images`, `image_mode`, `duration`, `aspect_ratio`, `resolution`, `idempotency_key` |
| Make music | `generate_music` with `model`, `prompt`, optional `instrumental`, `style`, `title`, `custom_mode`, `idempotency_key` |
| Follow a task to its result | `get_task` with the task `id` |
| See what the key can spend right now | `get_balance` |
| See what the key has been charged | `get_usage`, optionally `by_model: true` |

`generate_image` and `edit_image` wait 40 seconds for the image and return it
if it is ready by then; otherwise they return the task. `generate_video` and
`generate_music` return the task at once: a clip takes from half a minute to
several minutes, a song one to three. Then call `get_task` (it waits up to
`wait_seconds`, 45 at most) until the task is done, and give the user the URL.

Once a task exists, its id is in the tool's answer, also when the answer says
the task's status could not be read just now: keep the id and call `get_task`.
Every tool call is over within a minute, and a tool that could not submit says
whether anything was sent.

A local image is uploaded to Kunavo, which stores it under a public address
with a random name for the model to fetch. Do not use a picture as a source
that must stay private.

A result URL on `files.kunavo.com` is Kunavo's own copy and does not expire.
When a result says `archived: false`, the URL is the model provider's temporary
one: download it right away if it has to be kept.

### Typical requests

- *"Make me a hero image for the landing page."* `list_models` with endpoint
  `image`; pick by price and by what the model is described as good at;
  `generate_image`; give the URL, or download it into the project with curl if
  the user wants the file.
- *"Turn this screenshot into a 6-second clip."* `list_models` with endpoint
  `video`; choose a model whose capabilities include `image-to-video` and
  whose `duration_seconds` takes 6; state the listed price for 6 seconds at
  the tier you will ask for, check it against `get_balance`, and wait for a
  yes; `generate_video` with the image and `duration: 6`; `get_task` until
  done.
- *"What would this cost on a cheaper model?"* `list_models` with endpoint
  `chat`; compare the input and output prices per 1M tokens; answer from those
  numbers only.
- *"How much did the agent spend last week?"* `get_usage` with the dates and
  `by_model: true`; report the total and the models that cost the most.

## Without the MCP tools

Use curl as written in [references/api.md](references/api.md): list models,
chat, submit and poll an image, a video and a song, and read usage. The same
rules apply; the file also has the loop that polls a task.

## When something is refused

| Status | Meaning | Do |
| --- | --- | --- |
| 400 | The request is wrong; the message names the parameter | Fix it, then send again |
| 401 | The key is missing or not valid | Ask the user to set the key; do not retry |
| 402 | Balance too low, or a spend limit | Show the amounts and the link; stop |
| 403 | The key is limited to other IP addresses | Tell the user; it is set at https://kunavo.com/app/keys |
| 404 | The model is unknown, switched off, or on another endpoint | Read the catalog again and pick from it |
| 429 | Too many requests; nothing was made | Wait, then retry |
| 5xx | Kunavo or the model's provider failed | Chat: not billed, retry after a short wait. An image, a video or music: send again with the same arguments and idempotency key |
