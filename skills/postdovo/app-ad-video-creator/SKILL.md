---
name: app-ad-video-creator
description: Turn an app's screenshots and logo into a portrait 9:16 animated story video ad with voiceover, music and sound effects, in the app's own brand. Use whenever someone asks for a video ad, promo video, reel or short for an app or product, even before they have uploaded any files.
---

# App Ad Video Creator

Output: a 15–30 s **portrait 1080×1920, 30 fps MP4** ad (H.264 + AAC, about -14 LUFS), ready for
Reels, TikTok and Shorts. **Every visual comes from the person's screenshots and icon.** The ad
tells a story, the elements inside the screenshots move, and it has a professional voiceover and music.

These rules come from real rejected drafts. Follow them; they are the difference between "a slideshow"
and "an ad":

1. **Story, not a feature list.** Problem → reveal → 3 proofs → trust → call to action. A list of
   features ("1000+ games", "Puzzles", "Coloring") was rejected as having no feeling.
2. **Animate the content, not the screenshot.** Panning or zooming a flat screenshot was rejected.
   Cut characters, letters, numbers, buttons and cards out and move them one by one.
3. **Always portrait**, whatever shape the screenshots are. Never shrink a landscape screenshot into a
   small box, never fill with blur, never use black bars. Rebuild the scene for portrait (phone mockup,
   crop to the key part, or rearrange cutouts vertically).
4. **Only the person's visuals.** Don't invent characters, products, screens or features. Allowed extras:
   phone frame, plain background in the app's colours, arrows, tap ripples, sparkles, checklist, text.
5. **Keep original colours and details.** A loose background-colour rule once erased a character's green
   shoes; the person noticed immediately. Check every cutout on a magenta contact sheet.
6. **Never reuse audio from an uploaded video.** A store preview video's soundtrack contained a voice
   that clashed with the new one. Use uploaded videos for pictures only.
7. **Only numbers the person gave you** (downloads, rating, languages, prices).
8. **Look before the full render.** Preview stills of every scene, check them yourself, show the person.
9. **The brand comes from the person's resources, never from a preset or the app category.** Fonts,
   colours, text treatment, decoration and motion are measured or matched from their screenshots,
   icon, brand font, brand guide or website. Every brand choice must point to where it came from.

## Step 1 — Collect inputs (ask once, in one message)

**Hard requirement: do not start without the screenshots AND the logo/app icon.** The whole brand
(colours, fonts, style) is taken from them and saved as a brand kit. If either is missing, ask for it
and stop there: no plan, no drafts, no placeholder colours, no "default" look.

Two ways to get them:
- **The person uploads them** (preferred).
- **The official store page:** if the person gives the app's name or its App Store / Google Play
  link and you can browse the web, you may download the screenshots and icon from that official
  store listing yourself (full size, not thumbnails). Then show the person what you found (how many
  screenshots, the icon) and ask them to confirm it is their app before you continue. Never use
  images from other sites, and never invent screens.

If neither is possible (no web access, the app is not in a store, or the listing has fewer than 3
screenshots), ask for the files and stop. A saved brand kit (`brand.json`) from an earlier ad for
the same app can replace the logo/brand step, but screenshots are still needed for the content.

Minimum to start: **at least 3 screenshots** of the app and **the logo or app icon** (PNG/JPG/SVG
converted to PNG, ideally ≥ 512 px). Check the files you received: count them, check sizes, and
look at them. A logo smaller than 256 px or screenshots narrower than 1000 px: ask for bigger ones.

Required:
- **Screenshots, full size.** Store pages show small previews (e.g. 313×145). If the files are tiny
  (< 1000 px wide), ask for full-size ones. Tip for the person: copy the App Store image address and
  change the size part (e.g. `313x145bb`) to `2688x1242bb`, or export from their design files.
- **Logo / app icon** (required, see above).
- **App name, one-line description, audience, the problem it solves, 3 benefits, proof numbers,
  call to action** (e.g. "Download free on the App Store and Google Play").

Brand resources (ask, all optional): brand font files (.ttf/.otf) or font names, a brand guide,
the website URL, logo files, previous ads. If they have none, the screenshots + icon ARE the brand.

Optional: a screen recording (30–60 s, 1080p from a real phone; 360p store previews only work small,
inside a phone frame), a music file without vocals, voice preference, ad length (default 25 s).

If something optional is missing, use the defaults and say so in one line. Don't stall.

## Step 2 — Extract the brand from the person's resources

All styling lives in `brand.json` (read by `adkit.set_brand`). Build it from evidence, in this order
of priority: brand guide / font files the person gave → their website → their screenshots + icon.

1. **Draft the colours by measuring.** Run `python3 template_ad.py` once: it calls `auto_brand()` on
   all screenshots + icon and writes `brand.json` (measured colours) and `palette.json`, then stops.
   This draft is rough (it can pick up grass or a character's fur), so refine it:
   - `text_colors(img, box)` on a real headline in a screenshot → its exact fill (top/bottom of a
     gradient), outline colour and whether it has an outline. Use these for `head_top`, `head_bottom`,
     `head_outline`, and `text_style` (`outline-gradient` if top ≠ bottom and outlined, `outline`,
     `shadow` for clean text with a shadow, `plain`).
   - `pick(img, box)` on backgrounds, buttons, cards and labels → `bg_top`, `bg_bottom`, `accent`
     (the app's main action/button colour), `dark` (body text colour), `light` (card colour).
   - Do the same on the subtitle/body text for `sub_fill` / `sub_outline`.
2. **Match the fonts by eye.** If the person gave font files or names, use them (`font_head` can be
   a file path). Otherwise crop a large headline and run
   `font_compare(img, box, "same words", ["Fredoka", "Baloo 2", "Nunito", ...])`, look at the result
   and choose the closest Google font (shape of a, g, &, roundness, width, weight). Pick candidates
   from what you see: rounded, geometric sans, grotesk (Inter, Roboto, Montserrat), condensed
   (Oswald, Anton, Bebas Neue), serif, slab, script, display. Do the same for body text
   (`font_body`, `body_weight`). Set `case` to `upper` only if the app's headlines are all caps.
3. **Copy the look, not a genre.** `radius` = corner roundness of the app's cards/buttons (in px at
   1080 wide). `decor` = only decoration the screenshots really contain (`clouds`, `hill` with
   `hill` colours picked from the screenshots); empty for clean UIs. `motion` = the feel of the app's
   own visuals: `bouncy` for soft illustrated/cartoon styles, `smooth` for calm/minimal/clean UIs,
   `snappy` for high-contrast, sharp, action styles. If the person shared previous ads or videos,
   match their pace instead.
4. **Check it:** `python3 template_ad.py brand` → `brand_card.jpg` (headline, sub line, checklist,
   swatches and the measured palette). Compare it with the screenshots side by side; it should look
   like it belongs to the same app. Show it to the person with the plan.
5. **Save the brand kit.** Once the person approves the brand card, run
   `python3 template_ad.py kit` → `<App> Brand Kit.zip` with `brand.json`, `brand_card.jpg`,
   the logo, the font files used and `palette.json`. Send it to the person and tell them in one line:
   "Upload this kit next time and I'll reuse your brand exactly." When a kit is uploaded later, unzip
   it, copy `brand.json` (and the fonts) into the work folder and skip steps 1-3 of this section;
   only re-check the brand card if they say the brand changed.

## Step 3 — Plan the story

Look at every screenshot. Decide what the app does and which 3 screens prove the 3 benefits, and
the animation for each (see the recipes below).

Write the plan in chat before building, short:
- the 5 scenes with headline (max 6 words) and voiceover line for each,
- which screenshot and which animation each proof scene uses.

Story template (25 s; scale for 15/30 s):

| Scene | Time | Shows | Voiceover example |
|---|---|---|---|
| Hook | 0–4 s | the problem: dull grey phone, ticking clock, bold question | "Worried about screen time?" |
| Reveal | 4–7 s | screen bursts into colour, app's hero element jumps out (or logo pops) | "What if screen time actually taught them?" |
| Proof ×3 | 7–17 s | one benefit per scene, animated from a screenshot; checklist ticks each off | "With X, kids trace their ABCs," |
| Trust | 17–21 s | counter up to the proof number, 5 stars spin in | "Over four million downloads…" |
| CTA | 21–25 s | icon, app name, "Download FREE", stores | "Download X free today!" |

Hook ideas by type: kids → screen-time guilt; invoicing → chasing late payments; video editing →
"editing takes hours"; lectures → "no time for classes"; games → straight action, the hook is the
gameplay itself ("Can you survive level 10?").

## Step 4 — Animation recipes (what moves, by kind of screen)

These recipes are about what to animate, not about colours or fonts: the brand always comes from
Step 2.

| App type | Cut out / show | Animate |
|---|---|---|
| Kids / learning / illustrated | characters, letters, numbers, objects | drop-in with bounce, pop, letter tracing (reveal dashed path + glowing dot), "?" flips to the answer, idle bob/sway |
| Colouring / drawing / creative | the artwork, crayons/brushes | line-art version (edge filter) fills with colour under a moving crayon; finished-art sparkle |
| Video / photo editing | preview area, timeline, filter buttons | before/after wipe, timeline trim, filters switching on the preview, text/sticker popping on |
| Invoicing / finance / business | form fields, totals, charts, status labels | phone mockup; fields typed in one by one; totals count up; "PAID"/"SENT" stamp pops with a thud; charts draw |
| Lectures / courses / video learning | lesson cards, progress bar, play button, quiz | cards slide in, tap on play, progress fills, quiz answer turns green with a chime, badge/certificate pops |
| Games (shooting, racing, action, puzzle) | player, enemies, score, power-ups | fast cuts on the beat, zoom into action, screen shake on hits, muzzle flash/sparkles, score counter, "PLAY NOW"; `hit` sounds |
| Shopping / delivery | products, cart, price tags, tracking line | products fly into the cart, prices pop, tap "Buy", tracking line fills |
| Health / fitness / habits | rings, streaks, counters | rings fill, counters rise, checkmarks tick |
| Any interface | the screen in a phone | zoom to the key area, `tap()` ripple on the main button, cards slide in |

Text-heavy interface screens: keep them in the phone mockup and animate *inside* the screen
(highlight, tap, count, slide); don't cut tiny text out.

## Step 5 — Build with the helper scripts

**Setup, once per environment** (run it as a visible command; the scripts never install anything themselves):

```bash
python3 -m pip install -q numpy pillow scipy kokoro-onnx soundfile certifi
ffmpeg -version | head -1      # ffmpeg must already be installed
```
If pip refuses to install into a system Python, add `--break-system-packages`. The scripts download two
things on first use over HTTPS: Google font files from the npm registry (into `~/.adkit_fonts`) and the
voice model from GitHub (into `~/.kokoro`). If a download is blocked, tell the person; don't look for a workaround.

Scripts are in `scripts/` next to this file. Work in a folder with the person's files and copy
`adkit.py` and `template_ad.py` there.

```bash
cp <skill>/scripts/adkit.py <skill>/scripts/template_ad.py .
```

`template_ad.py` already renders a complete story ad (hook feed, reveal burst, phone with screens,
checklist, trust counter, CTA) in the brand from `brand.json`. It picks a landscape or portrait phone
from the screenshot shape. Fill in the block at the top (set `ALL_SHOTS` to every screenshot the person
gave), then **replace `proof_screen()` with real animation** for each proof scene (rule 2). Never
hard-code colours or fonts in scene code: use `BRAND[...]` values and `fancy()`. Useful `adkit` pieces:

- `cutout(img, box, holes=False, largest=False, extra_bg=[...], keep=fn)` — background removed using
  the colours at the crop's border. Leave ~20 px of background around the element. `largest=True` drops
  specks; `holes=True` also removes enclosed main-background areas (hole in an "a"); `extra_bg` adds
  colours like grass; `keep` protects colours. Then `contact_sheet(dict, "cs.jpg")` and **look at it**.
- `erase(screenshot, [(cutout.getchannel("A"), (x0, y0))], clean_col)` — remove an element from a
  screenshot so it can move (fills from a clean background column).
- `PhoneSpec(landscape=...)` + `.screen_from(img)` + `.draw(frame, screen, cx, cy, s, rot)` — mockup.
  Build animated screens at screen size: scale cutouts by `screen_width / screenshot_width`.
- `put(frame, img, cx, cy, s, rot, alpha, sx)`, `popS(t, t0)`, `bounce`, `back`, `ease`,
  `burst(...)`, `tap(...)`, `chip(text, p)`, `fancy(text, size, sub=False)`, `emoji(ch, size)`, `make_bg()`,
  `clip_frames(video, t0, dur, size, crop)` for recordings.

Layout: headlines around y = 250–430; main visual centred around y = 900–1000; nothing important in
the top 200 px, the bottom 400 px, or the right 120 px.

## Step 6 — Voiceover first, then time the scenes

```bash
python3 <skill>/scripts/voiceover.py lines script.json --voice af_heart --speed 1.05
```
`script.json` = `[{"id": "hook", "text": "..."}, ...]`, one short line per scene. It prints each
line's duration. Set the scene times in the template so each line fits its scene (start lines
~0.2–0.3 s after the scene cut), then:

```bash
python3 <skill>/scripts/voiceover.py place timing.json <total_seconds>   # -> vo/vo.wav
```
Voice: if the person has a brand voice (previous ads, website video), match its gender, accent and
energy; otherwise ask once or choose what fits their audience. Options: `af_heart` warm female,
`af_bella` bright female, `bf_emma` British female, `am_michael` calm male, `am_fenrir` energetic male. The first run
downloads ~350 MB of model files from GitHub. If that download is blocked, tell the person and offer
a version without voice, or ask them for a WAV recorded elsewhere (e.g. Google AI Studio).

## Step 7 — Preview, render, music, mix

```bash
python3 template_ad.py preview        # preview/strip.jpg: open it and check every scene
python3 template_ad.py render         # segments/*.mp4 -> ad_noaudio.mp4 (about 1 min)
python3 <skill>/scripts/music.py events.json music.wav      # events.json is written by the template
bash <skill>/scripts/mix.sh ad_noaudio.mp4 music.wav vo/vo.wav "<App> Ad.mp4"
```
- Add your own animation moments to `EVENTS` (`pop`, `check`, `ding`, `whoosh`, `hit`) so the sound
  effects land on them. Set `mood` (`happy`, `energetic`, `calm`, `epic`) to match the brand's
  `motion` and the person's existing ads/videos if they shared any.
- If the person gave a music file, use it instead of `music.py` (convert to WAV first).
- To fix one scene, re-render only that segment (`render_segments(frame, CUTS, only=[i])`), then
  `join` and mix again. New audio only: re-run the mix, the video is copied, not re-encoded.

## Step 8 — Check, then deliver

Before sending, pull frames from the final MP4 (`ffmpeg -vf fps=1,scale=110:-1,tile=13x2`) and check:
- every scene is portrait-filled, no blur, no black bars, no cut-off text,
- characters complete with their real colours,
- fonts, colours, corner radius and decoration match the screenshots (put a frame next to a
  screenshot; nothing should look like it came from a different app),
- numbers and app name exactly as given,
- voice lines match what is on screen; duration and loudness (`ebur128`) are right.

Deliver the MP4 with a one-line summary, then offer: a caption + 5 hashtags, other lengths
(15 s / 30 s), another voice, or a square 1:1 version.

Be honest about limits: characters from flat screenshots can move, bounce and turn, but cannot blink,
talk or wave unless the person supplies layered art (separate PNGs for arms, eyes, mouth). A real
1080p screen recording and a licensed music track are the biggest quality upgrades; mention them once.
