# YouTube metadata limits and rules (with sources)

Every rule below was read on the official YouTube Help Center or YouTube developer docs. Rules change: treat each line as "as of the check date, YouTube says …" and defer to the live page if they differ. `scripts/check-metadata.mjs` checks the hard limits in this file.

## Hard limits (the upload fails or the field is rejected)

| Field | Rule | Source (checked 2026-11-11) |
| --- | --- | --- |
| Title | At most 100 characters, no invalid characters. The Data API names `<` and `>` as the invalid ones. | https://support.google.com/youtube/answer/57404 and https://developers.google.com/youtube/v3/docs/videos (`snippet.title`) |
| Description | At most 5,000 characters, no invalid characters (`<`, `>`). The Data API counts 5,000 **bytes**, so a description in a non-Latin script can hit the API limit before Studio's character counter does. | https://support.google.com/youtube/answer/57404, https://support.google.com/youtube/answer/12948449, https://developers.google.com/youtube/v3/docs/videos (`snippet.description`) |
| Tags | At most 500 characters for the whole list. Commas between tags count, and a tag that contains a space is counted as if wrapped in quotation marks (`Foo-Baz` = 7, `Foo Baz` = 9). | https://developers.google.com/youtube/v3/docs/videos (`snippet.tags[]`) |
| Hashtags | If a video has more than 60 hashtags, YouTube ignores every hashtag on it. Hashtags contain no spaces. | https://support.google.com/youtube/answer/6390658 |
| Chapters | Written as timestamps in the description. The first timestamp must be `00:00`, there must be at least three, in ascending order, and each chapter must be at least 10 seconds long. Manual chapters override automatic chapters. | https://support.google.com/youtube/answer/9884579 |

## Official guidance (not enforced by the upload, but stated by YouTube)

- **Title**: "Be accurate." Viewers may only see part of the title, so keep it short and put the most important words near the beginning. Limit ALL CAPS and emoji. — https://support.google.com/youtube/answer/12340300 (checked 2026-11-11)
- **Description**: the first few lines are what viewers see first, so use them to describe the video. Identify 1–2 main words that describe the video and use them in both the title and the description. "Search terms are matched with the video and the text in the description." YouTube suggests the Research tab in YouTube Analytics and Google Ads Keyword Planner to find popular keywords and synonyms. Link related playlists. — https://support.google.com/youtube/answer/12948449 (checked 2026-12-24)
- **Search suggestions**: YouTube calls them search predictions. They "come from possible search terms related to what you're looking for and what other people have already searched for" and are made "based on factors like popularity or similarity". They carry no numbers and are not an endorsement. Predictions in the app can be personal; the bundled script asks without an account or cookies. — https://support.google.com/youtube/answer/9872296 (checked 2026-12-24)
- **Tags**: title, thumbnail and description matter more for discovery; tags "play a minimal role" and are mainly useful when the video's subject is commonly misspelled. "Adding excessive tags to your video description is against our policies on spam, deceptive practices, and scams." — https://support.google.com/youtube/answer/146402 (checked 2026-11-11)
- **Hashtags**: can go in the title or description; up to three hashtags YouTube considers most engaging appear by the title, and all of them stay in the description. Do not add hashtags unrelated to the video; the more you add, the less relevant they become for searchers. — https://support.google.com/youtube/answer/6390658 (checked 2026-11-11)
- **Misleading metadata**: the spam policy prohibits "maliciously misleading titles, thumbnails, descriptions, or imagery to trick users into clicking" (example: a title that promises a full match when the video is a clip). — https://support.google.com/youtube/answer/2801973 (checked 2026-11-11)
- **Paid promotion**: a video with branded content is declared in YouTube Studio (Paid promotion, "Yes, my video includes branded content"); the label does not replace your own legal disclosure duties. — https://support.google.com/youtube/answer/154235 (checked 2026-11-11)
- **A/B testing**: YouTube Studio can test up to 3 titles, 3 thumbnails, or 3 title + thumbnail pairs on a long-form video (desktop Studio, advanced features on; not Shorts, made-for-kids, private or age-restricted videos). The variant with the most watch time wins; tests can take up to two weeks. — https://support.google.com/youtube/answer/16391400 (checked 2026-11-11)
- **First 30 seconds**: the Audience retention report's "Intro" key moment is the share of viewers still watching after 30 seconds; a high intro means the opening matched the expectation set by the thumbnail and title. — https://support.google.com/youtube/answer/9314415 (checked 2026-11-11)

## Things YouTube does not publish (do not state them as rules)

- How many title characters are visible in each surface. Write as if only the first ~50–60 characters are seen (guidance from the "front-load" advice above, not a published number).
- A limit or ideal count for tags beyond the 500-character list cap.
- A length limit for pinned comments, the search volume of a phrase, or how the search suggestions are ordered. Never invent a volume or a rank; Google Ads Keyword Planner has volumes for Google searches, and the Research tab in YouTube Analytics shows what an audience searches for.
