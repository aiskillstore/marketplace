# The places

Read only the part that you need. Limits change. If a number decides something, check it on the official page.

- [X](#x)
- [LinkedIn](#linkedin)
- [YouTube](#youtube)
- [Product Hunt](#product-hunt)
- [Hacker News](#hacker-news)
- [Reels, TikTok and Shorts](#reels-tiktok-and-shorts)
- [Your own site and email](#your-own-site-and-email)

## X

| | |
|---|---|
| Video | 16:9. 90% of launch videos have this shape. Up to 140 s and 512 MB for a free account. [Premium allows longer files](https://help.x.com/en/using-x/premium-longer-videos) |
| Text | 280 characters. A link counts as 23, an emoji as 2 |
| Upload | The file itself, not a link to YouTube |

- The first frame is the thumbnail in the feed. It must work with your first line.
- Put the address in the end card and in the first answer, or in the post. We saw no clear effect of a link in the post, but only 2% of launch posts have one.
- X published [the code that orders the feed](https://github.com/xai-org/x-algorithm). In it, an answer or a share counts for much more than a like, and "not interested" costs a lot. So write something that people want to answer, and be there to answer back.
- Hashtags: only 2% of launch posts use them. Leave them out.

## LinkedIn

| | |
|---|---|
| Video | 16:9, or 4:5 if the interface fits. [Up to 10 min and 5 GB](https://www.linkedin.com/help/linkedin/answer/a1311816) |
| Text | 3,000 characters. People see about the first 2 or 3 lines, then "more" |

- Post from a person, not only from the company page.
- The first 2 lines tell a small work story: who had the problem, and what it cost.
- Write lines on the screen or add captions. Many people are at work, without sound.
- Say who it is for with the name of the job: "for support leads", "for accountants".

## YouTube

| | |
|---|---|
| Video | 16:9. The longer version with one full real job fits here |
| Title | 100 characters. About the first 50 are visible on a phone |
| Thumbnail | 1280×720. One thing, at most 4 words, a different text from the title |

- People come from search. Put the words of the task in the title: "How to approve refunds with an AI agent", not "Introducing Refundly 2.0".
- First line of the description: the address. Then 2 sentences, then the chapters with times.
- Do not expect the views of X. In [a YC talk](https://www.ycombinator.com/library/fY-this-is-how-you-should-actually-make-launch-videos), a founder tells how a video with 20,000 views on YouTube brought more users than 3 million views on X.

## Product Hunt

| | |
|---|---|
| Video | A YouTube link. It can be unlisted, but not private |
| Pictures | At least 2, 1270×760. The first one says what it does in 5 words |
| Icon | 240×240, under 3 MB |
| Tagline | 60 characters: what it does, for whom. No "best", no emoji |
| Description | 260 characters |

- The day starts at 12:01 AM Pacific time. You can prepare the page up to a month before.
- **First comment,** from the maker, 4 short parts: why you made it, what it does, what it cannot do yet, one question for the visitors.
- Ask for opinions, never for votes.
- The film must make sense with the picture gallery next to it: no slow intro. A company that sells a demo tool [looked at 5 top launches](https://www.clevera.ai/blog/product-hunt-launch-video): 4 of them show the product or say what it does in the first 8 s.

## Hacker News

- A [Show HN](https://news.ycombinator.com/showhn.html) is for a thing that people can try now. A video alone or a page to sign up is not enough. Link to the thing or the repository, and put the film in a comment or in the README.
- Title: `Show HN: <Name> – <what it does, plainly>`. No adjectives.
- First comment: why you made it, how it works, what is hard, what is missing. Use technical words.
- Do not ask friends to vote or to comment. The rules forbid it.

## Reels, TikTok and Shorts

| | |
|---|---|
| Video | 1080×1920. Make a new layout. Do not cut the sides off |
| Free space for buttons and captions | 290 px at the top, 670 px at the bottom, 65 px at the left, 120 px at the right |
| Length | 15 to 35 s for one idea |

- The first frame needs a face, a hand or a very big interface.
- Try one simple take of a person who shows the product, filmed with a phone. It looks natural next to the other videos there.
- The caption is the first line again, plus the address in the profile.

## Your own site and email

- **Top of the page:** a silent loop of the best 6 to 10 seconds. Not the full film. Make it small:

  ```bash
  ffmpeg -ss 8 -t 6 -i launch.mp4 -an -vf scale=1280:-2 -c:v libx264 -crf 24 -pix_fmt yuv420p -movflags +faststart loop.mp4
  ```

  ```html
  <video src="loop.mp4" autoplay muted loop playsinline></video>
  ```

- **Full film:** behind a picture with a play button, with sound. Use the strongest frame as the picture, not the first one:

  ```bash
  ffmpeg -ss 3 -i launch.mp4 -frames:v 1 -q:v 2 thumb.jpg
  ```

- **Email:** most mail programs do not play video. Send a picture with a play button that links to the page. The subject is your first line.
- **README:** a GIF or a short MP4 of the main moment, near the top.
