# YouTube facts this skill relies on (with sources)

Read on the official YouTube Help Center. Rules change; treat each line as "as of the check date, YouTube says …".

| Fact | Source (checked 2026-11-11) |
| --- | --- |
| The audience retention report's **Intro** key moment is the percentage of viewers still watching after the first 30 seconds. A high intro can mean the first 30 seconds matched the expectation set by the thumbnail and title. Key moments need a video of at least 60 seconds with at least 100 views. **Top moments** are where almost no one dropped off; **spikes** are rewatched or shared moments; **dips** are skipped moments or where viewers stopped watching. | https://support.google.com/youtube/answer/9314415 |
| The initial seconds are when viewers decide to stay or move on; titles and thumbnails should set clear expectations; YouTube looks at whether viewers feel satisfied after watching. | https://support.google.com/youtube/answer/16559650 |
| Titles should be accurate; viewers may only see part of the title. | https://support.google.com/youtube/answer/12340300 |
| Misleading titles, thumbnails or descriptions used to trick viewers into clicking break the spam policy. | https://support.google.com/youtube/answer/2801973 |
| End screens can be added to the last 5-20 seconds of a video; the video must be at least 25 seconds long; they can promote videos, subscriptions and more (up to four elements on 16:9); not available on made-for-kids videos. | https://support.google.com/youtube/answer/6388789 |
| Chapters: first timestamp 00:00, at least three in ascending order, each at least 10 seconds. | https://support.google.com/youtube/answer/9884579 |
| Videos with branded content are declared in YouTube Studio (paid promotion); creators remain responsible for legal disclosure requirements. | https://support.google.com/youtube/answer/154235 |

## Not official (use as guidance only)

- **Speaking rate.** YouTube publishes no speaking rate. Conversational narration is commonly around 130-170 words per minute; 150 is a reasonable default. The best number is the creator's own: have them read 150 words of the script aloud at recording pace and time it, then pass that rate to `estimate-runtime.mjs --wpm`.
- **Beat spacing of 60-90 seconds** is a working rule for keeping momentum, not a YouTube rule. The retention graph of the creator's own past videos is the real guide: dips show where viewers left.
