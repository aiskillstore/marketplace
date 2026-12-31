# Instagram Reels facts (with sources)

Instagram changes these numbers often. Each line says where it comes from and when it was last
checked; if the user's app shows something different, trust the app.

| Fact | Detail | Source (checked 2026-11-11) |
| --- | --- | --- |
| Maximum length in the app | "You can record and edit videos up to 20 minutes with Instagram Reels." | Instagram, Reels feature page FAQ: https://about.instagram.com/features/reels |
| Recommendation cutoff | "Reels over 3 minutes won't be recommended to new audiences." | same page |
| Publishing through the API | Reels 3 seconds minimum, 15 minutes maximum; aspect ratio 0.01:1 to 10:1, "we recommend 9:16 to avoid cropping or blank space" | Instagram Platform API reference, IG User Media: https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media |
| Cover image | 9:16 recommended; other ratios are cropped | same API page |
| Caption | up to 2,200 characters and 20 @mentions | same API page |
| Hashtags | "You can use up to 5 tags on a post." (caption and comments together) | Instagram Help Center: https://help.instagram.com/351460621611097 |
| Search | "For a post to be found in Search, put keywords and hashtags in the caption, not the comments." | Instagram, "Breaking Down How Instagram Search Works": https://about.instagram.com/blog/announcements/break-down-how-instagram-search-works/ |
| Licensed music | "The music available in our library is intended for personal, non-commercial use"; "certain business accounts and certain types of posts do not have access to the library" | Instagram Help Center, "Access to the licensed music library": https://help.instagram.com/402084904469945 |
| Sound Collection | Meta's Sound Collection has "over 14,000 songs and sounds which are entirely royalty free" and can be used commercially, including in ads | same Help Center page |
| Safe zones (ads guidance) | For Reels ads Meta recommends keeping at least 14% at the top, 35% at the bottom and 6% on each side free of text and logos | Meta Ads Guide, Instagram Reels: https://www.facebook.com/business/ads-guide/update/video/instagram-reels |

## What this means for a script

- **Length.** This skill writes 7-90 second Reels. Anything up to 3 minutes can still be
  recommended to non-followers; past 3 minutes a Reel only reaches existing followers.
- **Frame.** Shoot vertical 9:16. Keep on-screen text and faces inside the safe area: the bottom
  third is covered by the caption and buttons, the right edge by the action buttons. The ads
  safe-zone numbers above are a sound default for organic Reels too.
- **Music.** Never name a specific trending song in a script: availability differs by account
  type and country, and business accounts may not have the licensed library at all. Describe the
  sound instead (genre, tempo, mood, where the beat drops) and point business accounts to the
  Sound Collection or their own licensed or original audio.
- **Hashtags and caption.** At most 5 hashtags; the search keyword goes in the caption text.

## Guidance, not rules

- **Speaking pace.** Short-form voiceover usually runs at about 150-180 words per minute
  (2.5-3 words per second). The bundled timing checker defaults to 160 wpm.
- **Reading pace.** Viewers read about 3-4 short words per second of on-screen text; a line
  that has to be paused to read loses people.
- **Captions on.** Many people watch without sound. Burn in captions or use Instagram's
  captions sticker, and make the on-screen text carry the story by itself.
