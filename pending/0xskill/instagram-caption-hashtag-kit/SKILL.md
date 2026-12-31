---
name: instagram-caption-hashtag-kit
description: Turn a description of an Instagram post, carousel or Reel into a ready-to-paste caption kit - three caption lengths with a hook first line, the search keyword placed where Instagram Search reads it, a hashtag set built for Instagram's current 5-hashtag limit, alt text, and a first comment - then check it against Instagram's official limits with a bundled script. Use this whenever someone asks for an Instagram or IG caption, hashtags, alt text or a first comment, asks what to write under a post or Reel, pastes a caption to fix, shorten or make more searchable, or is about to post on Instagram and wants the copy done, even if they only say "insta caption" or "hashtags for this".
license: MIT. The full text is in LICENSE.txt
metadata:
  version: "1.0.1"
  updated: "2026-12-25"
---

# Instagram caption & hashtag kit

Produce one Markdown file the user can copy from straight into Instagram: three captions (short,
medium, long), a 5-tag hashtag set with two alternates, alt text, a first comment, and the result
of an automated limit check. Write every deliverable in the language the user writes in.

Instagram's rules changed recently and most advice online is out of date. The numbers in this
skill come from Instagram's Help Center and Meta's developer docs, with links and check dates in
`references/instagram-limits.md`. The ones that matter most:

| Rule | Limit |
| --- | --- |
| Hashtags per post | **5**, caption and comments counted together; more and the post may not publish |
| Caption length | 2,200 characters, hashtags included |
| @mentions per caption | 20 |
| Hashtag characters | letters, numbers, underscores; no spaces, `-`, `'`, `$`, `%` |
| Where Search looks | captions (and hashtags in captions), not comments |
| Alt text | up to 1,000 characters via the API; aim for 1-2 sentences |

If the user expects 30 hashtags (old advice), tell them in one or two sentences that Instagram's
Help Center now allows 5 per post, and give them a strong 5-tag set instead of the 30.

## 1. Gather the brief

From the user's message, pin down:

- **The post**: format (single photo, carousel with N slides, Reel), what is shown or said.
- **The goal**: the one action wanted (save, share, comment, follow, click the link in bio, DM,
  buy, visit).
- **The facts** that must appear: product, price, date, place, offer, collaborator handles.
- **The audience and voice**: who it is for; a sample caption if they have one.
- **The keyword**: the plain phrase someone would type into Instagram Search to find this post
  (for example "film photography for beginners", "Capitol Hill ceramics studio").

Do not stop to ask when something is missing: choose a sensible default, list it under
"Assumptions" at the top of the kit, and keep going. Ask only when you cannot tell what the post
is about. Never invent facts (prices, dates, results, claims); leave a visible placeholder such
as `[price]` and mention it in Assumptions.

If the user pasted an existing caption, keep everything factual from it (names, numbers, steps,
handles) and fix the structure, hook, length and hashtags. Say what you changed in a short
"What changed" list.

## 2. Write the hook first

The first line is all most people see before "more". Draft three hook options with different
patterns from `references/caption-formulas.md` (specific result, curiosity gap, direct address,
contrarian, number + payoff, scene, announcement), then use the strongest one.

A good first line:

- makes sense without the image and says what the post is about;
- includes the keyword when it fits naturally;
- stays within about 125 characters (guidance; the preview cuts there or earlier);
- has no hashtag, @mention or greeting ("Hey guys!" wastes the preview).

## 3. Write three captions

| Length | Target | Use it for |
| --- | --- | --- |
| Short | up to ~300 characters | Reels and image-led posts: hook, one line, CTA |
| Medium | ~250-1,000 characters | Most posts and carousels: hook, 2-4 short paragraphs or a list, CTA |
| Long | ~900-2,200 characters | Stories, lessons, detailed launches: hook, tension, substance, takeaway, CTA |

Each caption stands alone (the user picks one), so each carries the essential facts and the
keyword, ends with exactly one CTA, and puts the hashtags on their own last line. Use line breaks
between short paragraphs. Use emoji sparingly, as punctuation or bullets, never in place of words
that carry meaning. Put @mentions where the sentence needs them (credit, collab), never as a
block. Structures per post type and CTAs per goal are in `references/caption-formulas.md`.

## 4. Build the hashtag sets

Use the 5-slot method in `references/hashtag-strategy.md`: topic, niche, audience or place,
format or intent, and an optional branded tag. Every tag must describe this exact post. Give:

- the **primary set** (used in all three captions), as a table with each tag's role and why it
  fits;
- **Set B and Set C** as alternates for rotation, each in its own `hashtags` block, at most 5
  tags each.

Do not claim reach figures, post counts or "trending" status for any tag: this skill does not
look anything up on Instagram. If the user wants to vet a tag, they can search it in the app and
check that the top posts look like theirs.

## 5. Alt text

Write alt text for every image: one block per photo or slide (`alt-text-1`, `alt-text-2`, ...).
Describe what a sighted person gets from the image: the subject, the action, the setting, and
any text that appears on the image, in 1-2 plain sentences. Do not start with "Image of" (screen
readers already announce an image), do not stuff keywords or hashtags, and do not describe what
is not visible. Tell the user where to paste it: when posting, Advanced settings (Accessibility
on desktop) then "Write alt text"; for a posted photo, Edit then Accessibility.

For a Reel, Instagram's alt-text field is for photos; instead, recommend on-screen text and
captions on the video, and skip the alt-text blocks unless the user asks for a cover description.

## 6. First comment

Use the first comment for something that starts a conversation or adds value: a specific
question, a useful detail that did not fit (materials, sizes, timestamps, the full gear
list), or the answer to the question everyone will ask. Do not put hashtags in it: comment tags
count toward the same 5-tag limit, and Instagram Search reads captions, not comments.

## 7. Check against the limits

Write the kit to a file (default name `instagram-caption-kit.md`, or what the user asked for)
using the template below, then run the bundled checker from the skill folder:

```sh
node scripts/check-caption.mjs path/to/instagram-caption-kit.md
```

It reads the labeled code blocks (`caption-short`, `caption-medium`, `caption-long`, `caption`,
`hashtags`, `first-comment`, `alt-text-N`) and reports characters, hashtags, mentions, the first
line's length, broken hashtags (`#self-care` is read as `#self`), and the combined caption +
first-comment hashtag count. It needs Node 18 or newer and nothing else. Fix every error and
rerun until it exits cleanly; treat warnings as judgment calls and fix them unless you have a
reason. Paste the final summary line into the "Limit check" section. If Node is not available,
count by hand and say that you did.

## Output template

Use this structure. Keep the labels on the code blocks exactly as shown so the checker and the
user's copy button both work.

````markdown
# Instagram caption kit: <post in a few words>

**Format:** <photo / carousel of N / Reel> · **Goal:** <one action> · **Keyword:** <search phrase>
**Assumptions:** <defaults you chose, placeholders to fill, or "none">

## Hook options
1. <hook A> (used)
2. <hook B>
3. <hook C>

## Caption: short (<N> characters)
```caption-short
<caption>
```

## Caption: medium (<N> characters)
```caption-medium
<caption>
```

## Caption: long (<N> characters)
```caption-long
<caption>
```

## Hashtags
| Tag | Role | Why it fits |
| --- | --- | --- |
| #tag | topic | ... |

Alternate sets for future posts (5 tags max each):
```hashtags
#setB ...
```
```hashtags
#setC ...
```

## Alt text
```alt-text-1
<slide or photo 1>
```

## First comment
```first-comment
<comment>
```

## Limit check
<checker summary line, plus any warning you chose to keep and why>

## Next steps
<3-5 short bullets: paste, where alt text goes, when to post the first comment, what to watch in Insights>
````

Fill the character counts in the headings from the checker's output, not by estimate.

## Before you hand it over

- Every caption: ≤ 2,200 characters, ≤ 5 hashtags, hook first, keyword early, one CTA, facts
  from the brief only.
- First comment: no hashtags.
- One alt-text block per photo or slide (none for a Reel unless asked).
- The checker ran and shows 0 errors (or you said why it could not run).
- Reply to the user with the file path and a short summary; the full kit lives in the file.
