# The Kunavo API with curl

For when the Kunavo MCP tools are not connected. Every call needs the key in
the environment:

```
export KUNAVO_API_KEY="sk-kn-..."   # from https://kunavo.com/app/keys
```

The examples read the base URL from `KUNAVO_BASE_URL` and fall back to
`https://api.kunavo.com/v1`. Each one sets `MODEL` on its first line: replace
the placeholder with an id from the model list. Answers are JSON on one line;
an error is `{"error":{"message":"…","type":"…","code":"…","param":…}}` with a
4xx or 5xx status.

Every call has a time limit (`--max-time`). An example that submits something
prints the answer's status as `HTTP <code>`, and stands in parentheses so that
its `exit` ends the example and not your shell.

An example that submits prints the `Idempotency-Key` it sends before it sends
anything. One that follows a task prints the task's id as soon as it has it,
before it starts to wait. A shell that is cut off has shown them by then, and the task goes on:
read it again by its id, and do not submit again.
The wait ends by itself when the task is done, after a set number of polls
(about five minutes for an image, ten for a video or a song, which is longer
than many shells allow one command), or when five answers in a row are not the
task.

## What an answer means for the balance

- A 4xx answer is a refusal: no task was made and nothing was charged. Fix the
  request before sending it again.
- A task that ends `failed` is not charged. One whose error is
  `upstream_unconfirmed` was never confirmed by the model's provider: the same
  request can be sent again, with a new `Idempotency-Key`.
- A submit that got no answer, or a 5xx, may have been received all the same.
  Send it again with the **same** `Idempotency-Key`, an image's as a video's
  or a song's: the API then answers with the task it made, if it made one,
  and starts one only if it did not. Without the key nothing tells whether
  the first was received: the usage endpoint only counts an image once it is
  finished, as one more request of that model in that hour, and a second
  submit may make, and charge, a second one.
- A price in the model list is the model's listed price. What a request was
  charged is what the usage endpoint reports.

## List the models and their prices

Free. This is the catalog: the models the key can call now, nothing else.

```bash
BASE="${KUNAVO_BASE_URL:-https://api.kunavo.com/v1}"
curl -sS --max-time 30 "$BASE/models" -H "Authorization: Bearer $KUNAVO_API_KEY"
```

Each entry of `data` has:

- `id`: what to pass as `model`.
- `kunavo.endpoint`: which call takes it. `chat` → chat completions, `image` →
  image generation, `image_edit` → image edit, `video` → video, `audio_music`
  → music.
- `kunavo.capabilities`: what the model takes, for example `vision`,
  `image-to-video`, `first-last-frame`, `reference-image`,
  `multi-image-input`, `inpainting`. The API holds a request to them: a source
  image, several images, a mask or frames that a model does not take are
  refused with a 400 that names the field (`error.param`), and nothing is made
  or charged.
- `kunavo.max_reference_images` and `kunavo.max_input_images`: the most
  reference images a video model takes, and the most images an image-edit
  model takes; more are refused with a 400. Null where the list gives none.
- `kunavo.billing`: the listed price, in units of 1e-8 US dollars (divide by
  100,000,000). `inputPer1MMicroCents` and `outputPer1MMicroCents` are per 1M
  tokens; `perCallMicroCents` is per image, per video or per song;
  `perSecondMicroCents` is per second of video. On a model priced by tier it
  is the default tier's.
- `kunavo.tiers`: on an image or video model priced by tier, every tier and
  its listed price in US dollars: `parameter` is the request field that picks
  the tier (`resolution`, or `rendering_speed`), `default` the tier a request
  gets when it names none, and `options` each tier's `id` (the value to send)
  and `price_usd` (per image, per video, or per second of video). Null on a
  model without tiers.
- `kunavo.duration_seconds`: on a video model billed per second, the clip
  lengths `duration` may ask for (`min`, `max`) and the length made when it
  names none (`default`). Null on every other model.
- `context_length` and `kunavo.max_output_tokens`, on text models.

## Ask a text model

Charged per token. `MODEL` is an id whose endpoint is `chat`.

```bash
MODEL="<chat model id>"
BASE="${KUNAVO_BASE_URL:-https://api.kunavo.com/v1}"
curl -sS --max-time 120 "$BASE/chat/completions" \
  -H "Authorization: Bearer $KUNAVO_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"model":"'"$MODEL"'","messages":[{"role":"system","content":"Be brief."},{"role":"user","content":"Say hi"}]}'
```

The answer is `choices[0].message.content`; `usage` has the token counts. The
body is OpenAI Chat Completions: `tools`, `max_tokens` and `"stream": true` are
taken as they are there. What `response_format` guarantees depends on the
model family: https://kunavo.com/docs/chat#json-output.

A call the API answers with its error object is not billed. One that ran into
the time limit, or was answered by something other than the API (an error page
instead of JSON), may still be answered, and charged, on the other side.

## Generate an image

Charged per image. `MODEL` is an id whose endpoint is `image`. With
`"async": true` the answer is a task at once, which is then polled.

The submit carries an `Idempotency-Key`, which the image endpoints read with
`"async": true` (or an https `webhook_url`: any other is refused with a 400)
and refuse with a 400 on a request without it. The example makes a new key each time it runs (the time and four
random bytes) and prints it before it sends anything. **To retry the same
image** after a failure, run the example again with `KUNAVO_IDEMPOTENCY_KEY`
set to the key it printed: the API then answers with the task that key made,
if it made one, instead of making and charging another. A new image task and
a repeat are both answered 200. The key works as it does for a video (see
"Make a video").

```bash
(
LC_ALL=C
MODEL="<image model id>"
KEY="${KUNAVO_IDEMPOTENCY_KEY:-image-$(date +%s)-$(od -An -N4 -tx1 /dev/urandom | tr -d ' \n')}"
BASE="${KUNAVO_BASE_URL:-https://api.kunavo.com/v1}"
case "$KEY" in ""|*[!!-~]*) printf '%s\n' "The key has a blank or a character outside ASCII in it. Use letters, digits and punctuation."; exit 1 ;; esac
[ "${#KEY}" -le 128 ] || { printf '%s\n' "The key is longer than 128 bytes, and the API refuses one that long."; exit 1; }
printf '%s\n' "Idempotency-Key: $KEY"
OUT=$(curl -sS --max-time 60 -w '\n%{http_code}' "$BASE/images/generations" \
  -H "Authorization: Bearer $KUNAVO_API_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $KEY" \
  -d '{"model":"'"$MODEL"'","prompt":"a red bicycle on a wet street","size":"16:9","async":true}') || OUT=""
CODE=$(printf '%s\n' "$OUT" | tail -n 1)
TASK=$(printf '%s\n' "$OUT" | sed '$d')
ID=$(printf '%s' "$TASK" | sed -n 's/.*"id":"\(img_[^"]*\)".*/\1/p')
[ -n "$ID" ] || { printf 'HTTP %s, no task id. A 4xx is a refusal and made nothing. Otherwise run this again with KUNAVO_IDEMPOTENCY_KEY="%s" to find out whether the image was made.\n%s\n' "${CODE:-none}" "$KEY" "$TASK"; exit 1; }
printf '%s\n' "HTTP $CODE, task $ID"
n=0; unread=0
while [ "$n" -lt 100 ] && [ "$unread" -lt 5 ]; do
  n=$((n + 1))
  TASK=$(curl -sS --max-time 20 "$BASE/images/$ID" -H "Authorization: Bearer $KUNAVO_API_KEY") || TASK=""
  case "$TASK" in
    *'"status":"completed"'*|*'"status":"failed"'*) break ;;
    *'"id":"'"$ID"'"'*) unread=0 ;;
    *) unread=$((unread + 1)) ;;
  esac
  sleep 3
done
printf '%s\n' "$TASK"
case "$TASK" in *'"status":"completed"'*) ;; *) exit 2 ;; esac
)
```

When `status` is `completed`, the image is at `output.url`. When the example
ends without that (exit status 2), the task is still there unless it says
`failed`: read `/images/<id>` again later, and do not submit again. Optional
fields: `size` (a `"1536x1024"` size or a `"16:9"` ratio, which the API turns
into a shape the model takes) and `resolution` (on a model priced by
resolution, one of the ids in its `kunavo.tiers`, such as `"2K"`; it sets the
price). The API matches an id in any case and refuses any other value with
a 400, before anything is charged. Send an id from the list.

## Edit an image

Charged per image. `MODEL` is an id whose endpoint is `image_edit`. The source
is an https URL, or the file itself as a `data:` URI. The submit carries an
`Idempotency-Key`, made, printed and taken back as in the example above.

```bash
(
LC_ALL=C
MODEL="<image_edit model id>"
KEY="${KUNAVO_IDEMPOTENCY_KEY:-edit-$(date +%s)-$(od -An -N4 -tx1 /dev/urandom | tr -d ' \n')}"
BASE="${KUNAVO_BASE_URL:-https://api.kunavo.com/v1}"
case "$KEY" in ""|*[!!-~]*) printf '%s\n' "The key has a blank or a character outside ASCII in it. Use letters, digits and punctuation."; exit 1 ;; esac
[ "${#KEY}" -le 128 ] || { printf '%s\n' "The key is longer than 128 bytes, and the API refuses one that long."; exit 1; }
printf '%s\n' "Idempotency-Key: $KEY"
OUT=$(curl -sS --max-time 60 -w '\n%{http_code}' "$BASE/images/edits" \
  -H "Authorization: Bearer $KUNAVO_API_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $KEY" \
  -d '{"model":"'"$MODEL"'","prompt":"make the sky overcast","image":"https://example.com/street.png","async":true}') || OUT=""
CODE=$(printf '%s\n' "$OUT" | tail -n 1)
TASK=$(printf '%s\n' "$OUT" | sed '$d')
ID=$(printf '%s' "$TASK" | sed -n 's/.*"id":"\(img_[^"]*\)".*/\1/p')
[ -n "$ID" ] || { printf 'HTTP %s, no task id. A 4xx is a refusal and made nothing. Otherwise run this again with KUNAVO_IDEMPOTENCY_KEY="%s" to find out whether the image was made.\n%s\n' "${CODE:-none}" "$KEY" "$TASK"; exit 1; }
printf '%s\n' "HTTP $CODE, task $ID"
printf '%s\n' "$TASK"
)
```

A local file is sent inline (PNG, JPEG, WebP or GIF, 25 MB at most). The body
goes through a file because a picture is too long for a command line:

```bash
(
LC_ALL=C
MODEL="<image_edit model id>"
FILE="./photo.png"
KEY="${KUNAVO_IDEMPOTENCY_KEY:-edit-$(date +%s)-$(od -An -N4 -tx1 /dev/urandom | tr -d ' \n')}"
BASE="${KUNAVO_BASE_URL:-https://api.kunavo.com/v1}"
case "$KEY" in ""|*[!!-~]*) printf '%s\n' "The key has a blank or a character outside ASCII in it. Use letters, digits and punctuation."; exit 1 ;; esac
[ "${#KEY}" -le 128 ] || { printf '%s\n' "The key is longer than 128 bytes, and the API refuses one that long."; exit 1; }
BODY=$(mktemp)
{
  printf '{"model":"%s","prompt":"add a hat","async":true,"image":"data:image/png;base64,' "$MODEL"
  base64 < "$FILE" | tr -d '\n'
  printf '"}'
} > "$BODY"
printf '%s\n' "Idempotency-Key: $KEY"
OUT=$(curl -sS --max-time 120 -w '\n%{http_code}' "$BASE/images/edits" \
  -H "Authorization: Bearer $KUNAVO_API_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $KEY" \
  --data-binary "@$BODY") || OUT=""
rm -f "$BODY"
CODE=$(printf '%s\n' "$OUT" | tail -n 1)
TASK=$(printf '%s\n' "$OUT" | sed '$d')
ID=$(printf '%s' "$TASK" | sed -n 's/.*"id":"\(img_[^"]*\)".*/\1/p')
[ -n "$ID" ] || { printf 'HTTP %s, no task id. A 4xx is a refusal and made nothing. Otherwise run this again with KUNAVO_IDEMPOTENCY_KEY="%s" to find out whether the image was made.\n%s\n' "${CODE:-none}" "$KEY" "$TASK"; exit 1; }
printf '%s\n' "HTTP $CODE, task $ID"
printf '%s\n' "$TASK"
)
```

Both answers are an `img_` task: poll it at `/images/<id>` with the loop of
the example above. As there, an answer that is no task and no 4xx may have
been received all the same, and the example ends with status 1 and the key
that finds it out. A source sent inline again under the key does not make it
another request: the API compares a request without the addresses of its
images. The API stores an inline image under a public address with a random
name for the model to fetch; anyone who has that address can open it, and it
is stored before the rest of the request is checked.

Several reference images go in `"image_urls": [...]` alone, without `image`,
on a model with the `multi-image-input` capability. A `"mask"` (an image of
the source's dimensions that marks the part to change) is read by a model
with the `inpainting` capability, which may refuse an edit that brings none.

## Make a video

Charged per video or per second of video, as the model's price says. `MODEL`
is an id whose endpoint is `video`.

The submit carries an `Idempotency-Key`. The example makes a new one each time
it runs (the time and four random bytes) and prints it before it sends
anything. **To retry the same clip** after a failure, run the example again
with `KUNAVO_IDEMPOTENCY_KEY` set to the key it printed: the API then answers
with the task that key started, if it started one, instead of making and
charging another, and says so with a 200 where a new task gets a 202. The API
takes a key of at most 128 bytes, refuses a longer one with a 400, and keeps
it for as long as it keeps the task. A key stands for one request: sent again
with another prompt, other options or another model, or to another endpoint,
it is refused with a 400, which makes nothing. Never reuse one for a
different clip, a song or an image.

```bash
(
LC_ALL=C
MODEL="<video model id>"
KEY="${KUNAVO_IDEMPOTENCY_KEY:-clip-$(date +%s)-$(od -An -N4 -tx1 /dev/urandom | tr -d ' \n')}"
BASE="${KUNAVO_BASE_URL:-https://api.kunavo.com/v1}"
case "$KEY" in ""|*[!!-~]*) printf '%s\n' "The key has a blank or a character outside ASCII in it. Use letters, digits and punctuation."; exit 1 ;; esac
[ "${#KEY}" -le 128 ] || { printf '%s\n' "The key is longer than 128 bytes, and the API refuses one that long."; exit 1; }
printf '%s\n' "Idempotency-Key: $KEY"
OUT=$(curl -sS --max-time 60 -w '\n%{http_code}' "$BASE/videos" \
  -H "Authorization: Bearer $KUNAVO_API_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $KEY" \
  -d '{"model":"'"$MODEL"'","prompt":"a drone shot over a coastline","aspect_ratio":"16:9"}') || OUT=""
CODE=$(printf '%s\n' "$OUT" | tail -n 1)
TASK=$(printf '%s\n' "$OUT" | sed '$d')
ID=$(printf '%s' "$TASK" | sed -n 's/.*"id":"\(vid_[^"]*\)".*/\1/p')
[ -n "$ID" ] || { printf 'HTTP %s, no task id. A 4xx is a refusal and made nothing. Otherwise run this again with KUNAVO_IDEMPOTENCY_KEY="%s" to find out whether the clip was started.\n%s\n' "${CODE:-none}" "$KEY" "$TASK"; exit 1; }
printf '%s\n' "HTTP $CODE, task $ID"
[ "$CODE" != "200" ] || printf '%s\n' "200, not 202: this key already had a task. This is that task, not a new clip."
n=0; unread=0
while [ "$n" -lt 120 ] && [ "$unread" -lt 5 ]; do
  n=$((n + 1))
  TASK=$(curl -sS --max-time 20 "$BASE/videos/$ID" -H "Authorization: Bearer $KUNAVO_API_KEY") || TASK=""
  case "$TASK" in
    *'"status":"completed"'*|*'"status":"failed"'*) break ;;
    *'"id":"'"$ID"'"'*) unread=0 ;;
    *) unread=$((unread + 1)) ;;
  esac
  sleep 5
done
printf '%s\n' "$TASK"
case "$TASK" in *'"status":"completed"'*) ;; *) exit 2 ;; esac
)
```

When `status` is `completed`, the clip is at `output.url`. Optional fields:

- `duration`: whole seconds, on a model billed per second, within its
  `kunavo.duration_seconds` (a length outside it is refused with a 400; when
  it is left out, the default length is made and charged). A model billed per
  video does not read it.
- `resolution`: one of the ids in the model's `kunavo.tiers`, such as
  `"720p"` or `"1080p"`; it sets the price. The API matches an id in any
  case and refuses any other value with a 400, except on the Veo models,
  which read a value that contains `720`, `1080`, `4k` or `2160` as that
  tier, where the model has it. Send an id from the list.
- `image_urls`: source images, with `image_mode` `"frame"` (one image is the
  first frame, two are the first and the last) or `"reference"` (references
  that are not shown as frames; how many a model takes is its
  `kunavo.max_reference_images`). One
  frame needs a model with the `image-to-video` capability, two need
  `first-last-frame`, references need `reference-image`.

A clip takes from half a minute to several minutes. When the example ends
before the clip is done (exit status 2), the task is still there unless it
says `failed`: read `/videos/<id>` again later, and do not submit again.

## Make music

Charged per request; one request makes two tracks. `MODEL` is an id whose
endpoint is `audio_music`. The key works as it does for a video.

```bash
(
LC_ALL=C
MODEL="<audio_music model id>"
KEY="${KUNAVO_IDEMPOTENCY_KEY:-song-$(date +%s)-$(od -An -N4 -tx1 /dev/urandom | tr -d ' \n')}"
BASE="${KUNAVO_BASE_URL:-https://api.kunavo.com/v1}"
case "$KEY" in ""|*[!!-~]*) printf '%s\n' "The key has a blank or a character outside ASCII in it. Use letters, digits and punctuation."; exit 1 ;; esac
[ "${#KEY}" -le 128 ] || { printf '%s\n' "The key is longer than 128 bytes, and the API refuses one that long."; exit 1; }
printf '%s\n' "Idempotency-Key: $KEY"
OUT=$(curl -sS --max-time 60 -w '\n%{http_code}' "$BASE/audio/music/jobs" \
  -H "Authorization: Bearer $KUNAVO_API_KEY" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: $KEY" \
  -d '{"model":"'"$MODEL"'","prompt":"rain on a tin roof, slow piano","instrumental":true}') || OUT=""
CODE=$(printf '%s\n' "$OUT" | tail -n 1)
TASK=$(printf '%s\n' "$OUT" | sed '$d')
ID=$(printf '%s' "$TASK" | sed -n 's/.*"id":"\(msc_[^"]*\)".*/\1/p')
[ -n "$ID" ] || { printf 'HTTP %s, no task id. A 4xx is a refusal and made nothing. Otherwise run this again with KUNAVO_IDEMPOTENCY_KEY="%s" to find out whether the song was started.\n%s\n' "${CODE:-none}" "$KEY" "$TASK"; exit 1; }
printf '%s\n' "HTTP $CODE, task $ID"
[ "$CODE" != "200" ] || printf '%s\n' "200, not 202: this key already had a task. This is that task, not a new song."
n=0; unread=0
while [ "$n" -lt 120 ] && [ "$unread" -lt 5 ]; do
  n=$((n + 1))
  TASK=$(curl -sS --max-time 20 "$BASE/audio/music/jobs/$ID" -H "Authorization: Bearer $KUNAVO_API_KEY") || TASK=""
  case "$TASK" in
    *'"status":"completed"'*|*'"status":"failed"'*) break ;;
    *'"id":"'"$ID"'"'*) unread=0 ;;
    *) unread=$((unread + 1)) ;;
  esac
  sleep 5
done
printf '%s\n' "$TASK"
case "$TASK" in *'"status":"completed"'*) ;; *) exit 2 ;; esac
)
```

When `status` is `completed`, `output.tracks` has each track's audio `url` and
cover `image_url`. With `"customMode": true` the `prompt` is the lyrics and the
arrangement comes from `"style"`; `"title"` names the track.

## Read usage

Free. What this key has used and been charged, per UTC day (or `bucket=hour`),
and per model with `group_by=model`. A range may span 90 days by day, 7 days
by hour.

```bash
BASE="${KUNAVO_BASE_URL:-https://api.kunavo.com/v1}"
START=$(date -u -v-6d +%Y-%m-%d 2>/dev/null || date -u -d '6 days ago' +%Y-%m-%d)
END=$(date -u +%Y-%m-%d)
curl -sS --max-time 30 -G "$BASE/usage" \
  -H "Authorization: Bearer $KUNAVO_API_KEY" \
  --data-urlencode "start_date=$START" \
  --data-urlencode "end_date=$END" \
  --data-urlencode "group_by=model"
```

Each row of `data` has `bucket_start`, `model`, `requests`, `errors`, the token
counts and `cost_usd`. A request is counted once it has finished. It covers
this key only, and it is not the balance: read that below.

## Read the balance

What the key can spend right now. It costs nothing and changes nothing.

```bash
BASE="${KUNAVO_BASE_URL:-https://api.kunavo.com/v1}"
curl -sS --max-time 30 "$BASE/balance" \
  -H "Authorization: Bearer $KUNAVO_API_KEY"
```

- `balance_usd`: the account's wallet, the figure a 402 reports as
  `error.balance_usd`. It can be below zero.
- `reserved_usd`: what the account's running image, video and music tasks
  hold; `available_usd`: the wallet less that.
- `api_key.monthly_limit` and `account.monthly_cap`: a monthly limit on this
  key and a cap on the whole account, each `null` when there is none, else
  `limit_usd`, `spent_usd` (up to a minute behind), `remaining_usd` and
  `resets_at`.
- `auto_recharge.status`: `on`, `paused` or `off`.

Before a request runs the API reserves an estimate of its cost: for an image
or a video the listed price of its tier, times the seconds on a model billed
per second and times the number of images asked for; for a text request its
input plus its `max_tokens` of output, or 32,000 output tokens when it sets
none. It refuses the request with a 402 when that is more than
`available_usd`, or more than a `remaining_usd`. With auto-recharge on, a
request over `available_usd` can first have the wallet refilled from the
saved payment method (a charge to it) and be tried once more, but only when
`balance_usd` (holds not taken off) is under the threshold the account's
owner set and the limits on refills allow it; a 402 that comes while a refill
is under way has a `Retry-After` header. The limits count settled spend only,
on a count the API keeps for up to a minute: near a limit a request under
`remaining_usd` can be refused, or one over it admitted by as much as was
charged in the last minute, and requests running at the same time can
together pass a limit. So before an
expensive call, compare the tier's `price_usd`
(times the seconds) with these figures. The
estimate is not the charge: a request can be charged more than its listed
price, and the usage report says what it was. Every key of the account reads
the same wallet and cap.

## A refusal for money

A 402 whose `error.code` is `insufficient_balance` also carries
`error.balance_usd` (what the wallet holds), `error.needed_usd` (what the
request would reserve) and `error.topup_url`. Stop and show them to the user.
A 402 for a monthly limit carries no amounts: its message says which limit
it was, and the balance shows what is left under each.
Retry only when the answer has a `Retry-After` header (`-D -` on a curl prints
an answer's headers): an auto-recharge is then under way.
