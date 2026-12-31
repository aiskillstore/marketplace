# YouTube title, thumbnail and A/B test facts (with sources)

Every fact below was read on an official YouTube Help Center or Google developer page. YouTube
changes these rules (the thumbnail size limits have changed over time): treat each line as
"as of the check date, YouTube says ..." and trust the live page when it differs. Anything not
on an official page is in the last section, labelled as guidance.

## Titles

| Fact | Detail | Source (checked 2026-11-14) |
| --- | --- | --- |
| Length limit | "Video titles have a character limit of 100 characters and cannot include invalid characters." | https://support.google.com/youtube/answer/57404 |
| Invalid characters | The Data API: a title "may contain all valid UTF-8 characters except < and >". | https://developers.google.com/youtube/v3/docs/videos (`snippet.title`) |
| Writing tips | Be accurate (a title that misrepresents the video makes viewers stop watching, which can hurt discoverability); be succinct, because viewers may see only part of a title, so put the most important words near the beginning and episode numbers and branding at the end; limit ALL CAPS and emoji. Two kinds of titles: searchable (clear about what to expect) and intriguing (spark curiosity for viewers not searching for the topic). | https://support.google.com/youtube/answer/12340300 |

`scripts/check-titles.mjs` enforces the 100-character limit and the `<` `>` rule.

## Custom thumbnails

| Fact | Detail | Source (checked 2026-11-14) |
| --- | --- | --- |
| Who can upload | Custom thumbnails can be uploaded "if your account is verified". Custom thumbnails are an intermediate feature, unlocked by verifying a phone number; channels without verification do not get them. | https://support.google.com/youtube/answer/72431 and https://support.google.com/youtube/answer/9890437 |
| Resolution | Recommended "3840 x 2160 pixels for videos", "with a minimum width of 640 pixels for videos". Make the image as large as possible; it is also the preview image in the embedded player. | https://support.google.com/youtube/answer/72431 |
| Aspect ratio | "For videos, try to upload a thumbnail with an aspect ratio of 16:9." (Shorts: 9:16; podcast playlists: 1:1.) | same page |
| Formats | "image formats such as JPG or PNG" | same page |
| File size | Depends on the device you upload from: mobile, 2 MB for video thumbnails (10 MB for podcasts); desktop, 50 MB for video, Shorts and podcast thumbnails. | same page |
| Daily limit | A channel can upload only so many custom thumbnails per day ("Daily custom thumbnail limit reached": try again in 24 hours); limits vary by country/region and channel history. | same page |
| Where to upload | YouTube Studio, Content, the video's details, under "Thumbnail", Upload file. | same page |

The drafts this skill renders are 1280 x 720 PNG files (16:9, above the 640-pixel minimum
width, and well under 2 MB unless a large photo is placed in them; the renderer warns above
2 MB). The finished design can be exported larger, up to the recommended 3840 x 2160.

## Policy: misleading titles and thumbnails

| Fact | Detail | Source (checked 2026-11-14) |
| --- | --- | --- |
| Thumbnails policy | Don't post a thumbnail that shows, among other things, "A thumbnail that misleads viewers to think they're about to view something that's not in the video", vulgar or lewd language, graphic or shocking imagery. Violating thumbnails are removed and may lead to a warning or strike. | https://support.google.com/youtube/answer/9229980 |
| Spam policy | Not allowed: "Using maliciously misleading titles, thumbnails, descriptions, or imagery to trick users into clicking on a video that does not deliver what was promised." | https://support.google.com/youtube/answer/2801973 |
| Thumbnail guidelines | Thumbnails must follow the Community Guidelines; repeat offenses may remove custom thumbnail privileges for 30 days or end the account. | https://support.google.com/youtube/answer/72431 |

## A/B testing ("Test & compare")

The Help Center lists the page as "Test & compare thumbnails"; the article is titled "A/B test
titles & thumbnails", and in YouTube Studio the button is "A/B Testing". The older URL
https://support.google.com/youtube/answer/13861714 now redirects to the page below.

| Fact | Detail | Source (checked 2026-11-14) |
| --- | --- | --- |
| What you can test | "Title only", "Thumbnail only", or "Title and thumbnail"; up to 3 titles and/or thumbnails. | https://support.google.com/youtube/answer/16391400 |
| How the winner is chosen | Watch time (watch time share), not click-through rate. At the end, the option with the highest watch time is shown to all viewers. Results are "Winner", "Performed Same" or "Inconclusive"; with no clear winner, the first title / thumbnail you uploaded is used. | same page |
| How long | "Your test should be completed within two weeks"; a few days up to 2 weeks, depending on impressions, how recently the video was published and other factors. | same page |
| Who and what | Desktop YouTube Studio only; advanced features must be enabled. Not for Shorts, scheduled lives or Premieres (a Premiere becomes eligible after it ends); live archives can be tested. Not for videos that are made for kids, for mature audiences, or private. | same page |
| During the test | Changing the video's title or thumbnail stops the test. YouTube may keep a small control group that sees only the default title and thumbnail. Results are under Analytics, Reach, "How your A/B test is going". | same page |
| Resolution | If any test thumbnail is below 720p (1280 x 720), all thumbnails in the test are downscaled to 480p (854 x 480). | same page |
| YouTube's own tips | Test older videos first to limit the effect on the channel; variants that are too similar make tests run longer and may produce no winner; a video needs enough impressions for a clear winner. | same page |

## Measuring titles and thumbnails (YouTube's own advice)

On the tips page YouTube suggests: for general audiences, look at click-through rate on Home
and Suggested in the first 24 hours after publishing, on videos with above-average impressions;
for subscribers, the click-through rate in the Subscriptions feed in the first 24 hours. It also
suggests taking photos during the shoot so you have thumbnail options, using the rule of thirds,
a readable font if you add text, and not making the design too complex.
— https://support.google.com/youtube/answer/12340300 (checked 2026-11-14)

## Guidance, not YouTube rules

YouTube does not publish these; use them as working rules and say so when you do.

- **Visible title length.** YouTube publishes no number for how many characters show in search
  or on mobile. Working rule: the key words in the first 50-60 characters.
- **Duration stamp.** The video length appears in a small box in the bottom-right corner of the
  thumbnail in most feeds (observed, not documented). Keep text out of that corner; the
  renderer warns when text reaches it.
- **Seen small.** Feeds and the suggested list show thumbnails at roughly 160-360 pixels wide
  (observed). That is why the renderer's contact sheet previews each concept at 320 and 160
  pixels wide, and why the word budget is 4 words.
- **Contrast.** YouTube sets no contrast rule. The renderer uses the WCAG 2.2 ratios: 4.5:1 for
  text (WCAG's normal-text level, because thumbnail text is viewed tiny) and 3:1 for arrows and
  shapes (non-text contrast). — https://www.w3.org/TR/WCAG22/ (checked 2026-11-14)
- **No numbers on click-through.** Do not quote "average CTR", "faces get more clicks" or similar
  statistics; YouTube publishes none for this, and the A/B test decides by watch time anyway.

## Renderer dependency

| Item | Detail | Source |
| --- | --- | --- |
| Package | `@resvg/resvg-js` 2.6.2, a Rust SVG renderer with prebuilt binaries for macOS, Windows and Linux; no browser or system libraries needed | https://www.npmjs.com/package/@resvg/resvg-js |
| Licence | MPL-2.0 (free, including commercial use) | same |
| Install size | about 3-4 MB in `node_modules` | measured 2026-11-14 |
| Node | Node 18 or newer for the bundled scripts | |
| Cost | none | |

Fonts are matched by family name from the installed system fonts or from files passed with
`--font-file`. The renderer measures every character first and stops with a clear message
(naming installed fonts that would work) when the font lacks a character, instead of drawing a
line in a fallback font.
