# Instagram limits for captions, hashtags, mentions and alt text

Every rule below comes from an Instagram or Meta page, quoted or closely paraphrased, with the
date it was last checked. Instagram changes these numbers: when a user reports that the app
behaves differently, believe the app and the current Help Center over this file.

## Hard limits

| What | Limit | Source (checked 2026-11-11) |
| --- | --- | --- |
| Hashtags per post | **5** ("You can use up to 5 tags on a post.") | Instagram Help Center, "Use hashtags on Instagram": https://help.instagram.com/351460621611097 |
| Hashtags over the limit | "If you include more than 5 tags on a single photo/video, your comment won't post." | same page |
| Where hashtags go | "You can add hashtags in the caption or comments of your post." | same page |
| Hashtag characters | "Numbers are allowed in hashtags. However, spaces and special characters, like $ or %, won't work." | same page |
| Private accounts | When private profiles tag posts, the posts do not appear publicly on hashtag pages. | same page |
| Own posts only | "You can only tag your own posts." | same page |
| Caption length | Maximum 2,200 characters | Instagram Platform API reference, IG User Media, `caption`: https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media |
| @mentions per caption | 20 @ tags | same API page |
| Alt text length (API) | "Alternative text, up to 1000 character, for an image." | same API page, `alt_text` |
| Photos and videos per carousel | up to 20 | Instagram Help Center, "Share a post with multiple photos or videos": https://help.instagram.com/269314186824048 |

### The 30-hashtag rule is gone

For years the limit was 30 hashtags, and many guides, scheduling tools and even the API page
above (which still says "30 hashtags") repeat it. The Instagram Help Center now says 5 per post,
counting caption and comments together. Plan every set for 5 and say so when a user asks for
more: a caption with more than 5 tags risks not posting at all.

## How Instagram Search reads a post

From Instagram's own explanation of Search (about.instagram.com, "Breaking Down How Instagram
Search Works", checked 2026-11-11):
https://about.instagram.com/blog/announcements/break-down-how-instagram-search-works/

- "The text you enter in the search bar is by far the most important signal for Search. We try to
  match what you type with relevant usernames, bios, captions, hashtags and places."
- "For a post to be found in Search, put keywords and hashtags in the caption, not the comments."

Consequences for the kit: write the keyword phrase people would type into the caption itself
(early, in plain words), keep hashtags in the caption, and use the first comment for something
other than hashtags.

## Alt text in the app

Instagram Help Center, "Edit the alternative text for a post" (checked 2026-11-11):
https://help.instagram.com/503708446705527

- Instagram writes automatic alt text with object recognition; "You can replace this text to
  provide a better description of a photo."
- New post: after choosing a filter, open Accessibility (Advanced settings on mobile) and write
  the alt text. Existing post: Edit, then Accessibility.
- "Keep in mind that this description will only be read if someone is using a screen reader to
  access Instagram."

The Help Center describes alt text for photos. For a Reel, the useful accessibility work is
on-screen text and captions on the video itself.

## Guidance, not rules

These are working rules of thumb, not published limits. Present them as guidance.

- **Preview length.** The feed shows only the start of a caption (about the first line or two,
  depending on screen and line breaks) before "more". Put the hook in the first ~125 characters.
- **Alt text length.** One or two sentences (under ~250 characters) reads well on a screen
  reader; the 1,000-character API limit is a ceiling, not a target.
- **Hashtag relevance.** With only five slots, every tag has to describe this exact post.
  Five precise tags beat five broad ones that millions of unrelated posts also use.
