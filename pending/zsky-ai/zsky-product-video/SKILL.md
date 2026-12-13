---
name: zsky-product-video
metadata:
  version: "0.4.0"
description: |
  Turn a finished ZSky product image into a short ad clip with sound: hero
  turntable, pour or splash, unboxing reveal, lifestyle in-hand. Picks a shot
  recipe, writes the motion prompt, animates the image and delivers the clip.
  Animates the user's own product photo only when the connection's animate
  tool accepts an attached file.
  Use when: "product video", "make my product image move", "animate my product
  shot", "ad clip for my product", "turntable video", "pour shot", "splash
  shot", "unboxing video", "product reel", "TikTok Shop video".
  NOT for: product stills (use zsky-product-photos), creator-style handheld
  clips (use zsky-ugc-style-video), several opening hooks for one ad (use
  zsky-video-hooks), a multi-shot story (use zsky-explainer-video), a clip
  with no product (use zsky-short-videos).
---

# Product video

Makes a short ad clip from a finished product image: the product or the camera
moves, and the clip carries sound made in the same pass. One recipe, one clip
at a time.

## Runtime essentials

The full contract is in the `zsky` skill and video craft is in
`zsky-short-videos`; load them when a tool returns an error. These rules hold
even without them:

- Submit one clip, wait until `zsky_check_status` reports a final status, then
  submit the next. Never run clips in parallel.
- While a job is queued, relay the latest `queue_message` in one short line
  when it changes. Never promise a finish time. If a submission returns a
  `plan_note`, relay it once, as given.
- When a clip completes, call `zsky_show_result` once with that exact job ID
  when the tool is available, and give the result link. Never poll with the
  viewer and never format a video as a Markdown image.
- A `blocked` job or a content-policy error is final: show ZSky's message and
  stop. Never reword, split or resubmit it.
- Generation through this connection follows the connected account's ZSky
  plan, the same as on zsky.ai, and is included with it. There is no per-use
  charge, so never quote a price. (With the optional local package on an API
  key, follow the cost check in `zsky`.)
- Never list or compare plans or suggest changing plan. Plan changes happen on
  zsky.ai.
- If the ZSky tools are missing, signed out or refused by a permission
  setting, say so and stop. Never make the clip with another generator.

## The starting image

Check the current `zsky_animate_image` input schema before you promise
anything:

- **It has an `image_file` field.** The host lets the user attach a photo. The
  user may attach one product photo: JPEG, PNG or WebP, up to 18 MB. Pass the
  host's file object exactly as given, with the motion prompt, and no other
  source. ZSky runs a strict safety check on the photo before anything starts.
  If the check stops it, show ZSky's message in the conversation as given (it
  says why, and that no animation started) and stop. For a nudity block,
  invite a different photo without nudity. Never resubmit that photo, never
  switch to a text-only clip, and never open a viewer for it. A photo can also
  pass this check and come back later as a blocked job; that is final too. If
  the attachment is missing or its link has expired, ask the user to attach it
  again. Keep the file's link out of replies. Use the shape the user asked
  for, or the closest of `9:16`, `16:9` and `1:1` to the photo, and say the
  framing can change.
- **No `image_file` field.** This connection animates only a finished ZSky
  image from this account, named by its `source_job_id`. Say so plainly, in
  one line, when the user offers their own photo. Offer to make a ZSky image
  from their own description first, and call it what it is: a generated image,
  not their photo. Never copy their photo's contents into a prompt to imitate
  it, and never present a generated image or clip as their photo or their
  product moving.

With two or more attachments, ask which one to animate before submitting.

**From a finished ZSky image.** Use a product image ZSky made for this
account: one made earlier in this conversation, or a job the user names. When
there is none, follow `zsky-product-photos` to make one product image in the
clip's shape first (`9:16`, `16:9` or `1:1`), wait for it to complete, show it
once, then animate it. A request to make the image and animate it authorizes
both jobs; do not add a still-approval step unless the user asked for one. For
an unboxing reveal, make the still show the closed box, so the motion can
reveal the product. A still made from a description is a generated product
that looks like theirs, not their actual product; say so once when you deliver
it.

## Intake (one message, only what is missing)

1. **The product:** which finished ZSky product image to use, or the product
   to make one of (an attached photo only when the connection takes one).
2. **Where it runs:** vertical, landscape or square.
3. **The recipe:** offer the four below by name.
4. **Length:** 5 seconds unless the user asks for more and the plan includes
   it.

## Length, shape and mode

- **Length:** 5 seconds by default. Use 7 or 10 seconds only when the user
  asks and `zsky_usage` shows the plan includes it. Every plan makes 5-second
  Fast clips in HD with sound; that is what a free account makes. Longer clips
  and the quality and cinema modes follow the plan. Clips longer than 10
  seconds are not made through a connected app; plan several shots instead.
- **Shape:** `9:16` for Reels, TikTok and Shorts; `16:9` for YouTube and the
  web; `1:1` for a square feed. Keep one shape across a set.
- **Mode:** `fast` by default; it works on every plan. Offer `quality` or
  `cinema` only when `zsky_usage` shows the plan includes it (cinema is 5
  seconds).

## Sound

Every ZSky clip comes with sound made in the same pass as the picture: ambient
sound, effects and music that fit the scene. Add one short sound cue to the
prompt (for example "soft rain on glass, low warm synth pad"); the result can
differ, so never promise exact music or effects. ZSky does not make a person
speak a script: there is no dialogue, voiceover, narration or lip-sync through
this connection. Never promise them.

## Shot recipes

Write only what moves, how the camera moves and the sound. The image already
supplies the scene; describing it again can change it.

| Recipe | Best for | Motion prompt | Sound cue |
|---|---|---|---|
| Hero turntable | Any product with a front label | "The product turns slowly a quarter turn on a seamless turntable. The camera holds at product height while a soft key light glides across the surface. Smooth, premium pace." | "quiet studio room tone, soft low synth swell" |
| Pour or splash | Drinks, sauces, skincare, cleaning products | "A thin stream of amber liquid pours into the glass beside the product; droplets catch the light. Slow push in, slow-motion feel." | "liquid pour, gentle splash, light fizz" |
| Unboxing reveal | Gifts, cosmetics, gadgets | "The lid of the plain kraft box lifts away and tissue paper folds back to reveal the product. The camera cranes down toward it. Warm morning light." | "paper rustle, soft lid slide, light chime" |
| Lifestyle in-hand | Everyday products | "An adult hand enters from the right, lifts the product from the table and tilts it toward the window light. Shallow depth of field, natural handheld feel." | "cafe ambience, soft morning birds" |

Habits that keep the product intact:

- One motion and one camera move per clip. Slow moves keep labels readable;
  fast spins and liquid over the label smear it.
- Keep the label facing the camera at the start and the end.
- Labels, logos and fine print can shift while things move. Never promise that
  every frame reproduces them exactly.
- Hands are adult hands, shown from the wrist down or cropped; no face is
  needed.

## Run

1. Make or pick the still (see The starting image).
2. Call `zsky_animate_image` once with the source (`source_job_id`, or the
   `image_file` when the connection takes one), the motion prompt with its
   sound cue, `aspect_ratio` matching the still, `duration_seconds` and
   `mode`.
3. Wait with `zsky_check_status`, relaying the queue message. Show the
   finished clip once and give its link.

A request for one clip authorizes one video job. For a second recipe, ask
first.

## Deliver

One short message: the clip and its link, and one line naming the recipe,
length and shape. Text inside generated video is unreliable. Add headlines,
prices the user gave, captions and the call to action afterwards in an editor,
or with the local finishing in `zsky-creative-studio` on hosts that can run
it.

## Hard rules

- People in any scene are adults, 18 or older. Never write anyone younger into
  a prompt, a recipe or an example.
- No real person's likeness: no celebrities, influencers, public figures or
  anyone the user names. No other company's logo or product as a subject.
- Use only claims, prices and offers the user gave you.
- A blocked image, photo or clip is final.
