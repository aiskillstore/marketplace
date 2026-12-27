---
name: launch-video-review
description: Check a finished or draft launch video, demo video, product video or ad, and answer "ship" or "fix first" with the exact seconds. Use this skill when someone shares an MP4, MOV or WebM and asks for feedback, a review, "is this good", "what would you change", "why do people stop watching" or "is it ready to post", when someone must choose between two versions, and before any video goes to X, LinkedIn, YouTube, Product Hunt or a landing page. It measures the file (empty first frame, black gaps, still parts, cuts, loudness, size, format) and makes picture sheets, so that an agent really sees the film and does not guess.
license: MIT
compatibility: Needs Node.js 18 or newer and FFmpeg (ffmpeg and ffprobe).
metadata:
  author: Shipdex
  version: "1.2.0"
---

# Launch video review

Look at the film as a stranger looks at it: small, without sound, with a thumb that is ready to go on. Then say what to change, in order of effect.

`<skill>` is the folder of this file.

## 1. Measure and make the pictures

```bash
node <skill>/scripts/check-video.mjs launch.mp4 --for x
```

`--for` takes `x`, `x-premium`, `linkedin`, `youtube` or `vertical`. Add `--script launch-video/script.json` if there is one: you get one more sheet, with one picture for each part of the script. The pictures go to a folder next to the video. The script never changes the video.

Is there only a link? Ask for the file. Do not review a film from its title or its description.

## 2. Look before you read

Open the pictures in this order. **Do not read the script, the brief or the README first.** You can be a stranger only once.

1. `phone.jpg`: six moments at the width of a phone. Write down in one line what you think this product does.
2. `opening.jpg`: the first 6 seconds, one picture each half second.
3. `film.jpg`: the full film in 24 pictures. The last one is the last frame. The report says how long that picture holds.
4. `script.jpg`, if you made it: does each shot show what the script says?

Only now read the script or ask what the product does. If your line was wrong, that is the most important result of this review.

## 3. Ask as three people

| Who | They ask |
|---|---|
| **The stranger,** no sound, 5 seconds | What is this? What do I look at first? Is something happening? |
| **The buyer** | What can I do with it? Is this my problem? Do I see it work? Where do I start? |
| **The sceptic** | Which number has no source? Is this screen real? What is faster than in real life and does not say so? What do they not show? |

Then compare with what strong launch videos do:

| | Strong | Weak |
|---|---|---|
| Product on the screen | by 5 s | after 10 s |
| Problem | 0 to 8 s | over 8 s |
| Demo | half of the film | under 35% |
| Hard cuts | fewer than 10 a minute | over 20 a minute |
| End card | 3 to 5 s, one address | under 3 s, or 3 addresses |
| Length | 20 to 45 s, or one full job in 2 min and more | 60 to 120 s |

In 845 launch videos on X, the films that did the first three got 31% more likes and 59% more saves for each view. That is a link, not a proof. A film that breaks one target for a good reason can still be good. Say the reason.

## 4. Give the answer

Choose one:

- **Ship it.** A stranger knows what it does by 10 s, nothing is broken, and each claim has a source.
- **Fix first.** The idea works, but 1 to 5 things stop people.
- **Go back to the script.** There is no moment that a person would show to a colleague, or there is almost no demo. Better cuts cannot repair that. Say it now, not after three more renders.

```markdown
**<Ship it / Fix first / Go back to the script>**

A stranger understands after 5 seconds: "<your line from step 2>"

| # | When | What is wrong | What to do |
|---|---|---|---|
| 1 | 0.0-1.4 s | <what you see in the picture> | <one exact change> |

**Keep:** <1 or 2 moments that work, with their seconds>
**Numbers:** product at _ s, problem _ s, demo _%, end card _ s, length _ s
**I did not check:** <the sound, a claim without a source, …>
```

- At most 5 changes. The first one must help the most. With a list of 20, people fix the easy ones.
- Give the seconds and the exact change. "Make it more dynamic" helps nobody. "At 6.0 s, zoom on the green row until the amount is 48 px high" helps.
- Be direct and kind. A soft review costs the user the launch day. Say also what works, so that they do not cut it.
- A file with nothing to fix can still be boring. The script measures the file. You judge the film.

## The sound

You can measure loudness, but most agents cannot hear. If you did not hear it, say so and give the user this short test: listen once with headphones and once on the phone speaker. Is each word clear? Is the name said correctly? Is the music too loud? Does a sound come too late? If you have a tool that writes down speech, compare its text with the script.

## Small repairs without a new render

These make a new file and keep the old one.

| Problem | Command |
|---|---|
| Slow or empty start: cut the first 1.4 s | `ffmpeg -ss 1.4 -i in.mp4 -c:v libx264 -crf 17 -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart out.mp4` |
| The end card is too short: hold the last frame 2 s more | `ffmpeg -i in.mp4 -vf tpad=stop_mode=clone:stop_duration=2 -af apad=pad_dur=2 -c:v libx264 -crf 17 -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart out.mp4` |
| Too quiet or too loud | `ffmpeg -i in.mp4 -c:v copy -af loudnorm=I=-14:TP=-1.5:LRA=11 -c:a aac -b:a 192k -movflags +faststart out.mp4` |

Text that is too small, a wrong screen or a weak opening needs a change in the film itself.

## What you see, and what it often means

| You see | The real cause | Try first |
|---|---|---|
| "I do not know what it does" | The film shows the interface but not the result | 8 words on the first shot that say what happens |
| It feels slow | Things come in one by one and nobody waits for them | Start with the scene complete. Cut the time before each action |
| It feels nervous | Text, cursor and camera move together | Stop two of the three |
| It looks like a template | Made-up screens, and every scene has another style | The real interface, one background, one font |
| People stop at 10 s | The best moment comes at 25 s | Move it to the start |
| It is clear but nobody cares | It shows a feature, not a job | Use one real case with a name and a number |

## Two versions

Run the script on both. Compare the openings first, then the rest. Choose one and give the reason in one line. If you can take the opening of one and the demo of the other, say so.

## After the changes

Run it again and look at the same seconds again. A repair can break the shot after it. Repeat until nothing is left to fix, then give the final answer.
