---
name: launch-video-post
description: Write the words around a launch video and the plan for launch day - the X post and thread, the LinkedIn post, the YouTube title and thumbnail, the Product Hunt tagline, description and first comment, and who does what in the first two hours. Use this skill when someone has a video, demo or feature to announce and asks for a tweet, a launch post, a caption, a title, a tagline, "what do I write with this video", "when should I post" or "how do we get more views or sign-ups". It also checks the length as X counts it, and finds long first lines, empty words and open blanks.
license: MIT
compatibility: The checker needs Node.js 18 or newer. No packages to install.
metadata:
  author: Shipdex
  version: "1.2.0"
---

# Launch video post

People see the first line and the first picture together. They decide in one second. So the post is a part of the film, not an extra.

`<skill>` is the folder of this file. **You write. The user posts.** Never publish, send or schedule for the user.

## 1. Get the facts

- The film: its opening line, its first picture, its end card. Look in `launch-video/`.
- What is new, for whom, and the one address. Where the proof is.
- Who posts: a person or the company account? Write "I" for a person and "we" for a company.
- Where: X, LinkedIn, Product Hunt, YouTube, the site. Ask if you do not know. One place done well is better than five done fast.

## 2. Write the first line

Write 8 first lines. Choose 1. **8 words or fewer.** On X, these posts got 47% more views. Posts with 20 words or more in the first line got half the views and 32% fewer saves.

The line and the first picture must do different jobs. If the film opens on "Your agent approved 13 refunds in 38 seconds", the post must not say it again. The film shows it. The line says who it is for, or why it exists.

| Kind | Example (made-up product) |
|---|---|
| What people can do now | "You can stop approving refunds by hand" |
| The result | "13 refunds. 38 seconds. Nobody typed." |
| The reason | "I spent Mondays clicking Approve. So I built this." |
| The news, for a known name | "Refundly now works in Slack" |
| The doubt | "Would you let an agent refund your customers?" |

Leave out "We are excited to announce". Start with the sentence after it.

## 3. Write the post

```text
<First line: 8 words or fewer>

<What it does and for whom. One or two short sentences.>

<One fact that makes it easy to believe, or 3 short lines about what it does>

<One thing to do: address, command, or a question>
```

- Short is good. Up to 140 characters got 23% more likes. Over 280 got 23% fewer.
- Do you want saves and not only likes? Give something to keep: a list, a command, a price, "free" or "open source" if it is true. Posts that say "free" or "open source" got 66% more saves.
- Put the news in the film too. Many people see the film without the post.
- Use the facts of the brief. No new claims in the post.

**Careful with these:**

- *"Comment a word and I send you the link"* got 84% more views but not more likes. Use it only if someone really answers each person.
- *"World's first"* got more views and 18% fewer likes. Say it only if you can prove it.
- *Naming many accounts with @* went with 62% fewer views. Tag only people who are in the story.
- *"Introducing X"* works for names that people already know.

**The thread** is 0 to 3 answers under the post, not a second announcement. Good answers: how it works in 3 steps, how you measured the number, what it cannot do yet, the link with the price.

## 4. Write for the other places

Read [references/channels.md](references/channels.md) for the places that you need: X, LinkedIn, YouTube, Product Hunt, Hacker News, Reels and TikTok, and your own site. It has the limits, the shape of the video and what to write. Do not paste the same text everywhere.

## 5. Check

Save each text in its own file. Put a line with only `---` between the posts of a thread.

```bash
node <skill>/scripts/check-post.mjs x.txt
node <skill>/scripts/check-post.mjs tagline.txt --for ph-tagline     # also: linkedin, youtube-title, ph-description
```

Change each **FIX**. Think about each **CONSIDER**. Then read the first line next to the first picture of the film, small, and ask: would I stop?

## 6. Plan the first two hours

Views depend more on who shares and answers in the first hour than on the film. Make the plan with names, not with "the community".

```markdown
| Time | Who | Does what |
|---|---|---|
| The day before | <name> | Sends the film and the time to <5 to 10 people who really use it or helped> |
| 0:00 | <name> | Posts. Checks that the video plays, on a phone and without login |
| 0:02 | <name> | Adds the answers with the link and the details |
| 0:05-2:00 | <name>, <name> | Answer every question with a fact, a picture or a short clip |
| 1:00 | <name> | Writes down the 3 questions that come most |
| The next day | <name> | Posts a 10 s clip that answers the first question |
```

- Ask people to try it and to say what they think. Do not ask for likes or votes. Product Hunt and Hacker News do not allow it.
- **When:** Tuesday got the most views, Friday and Saturday about half. The hour showed no clear effect. Choose an hour when the team is awake for two hours after it.

## 7. Count the right thing

A view is not a user. One company had [a video with 49 million views and fewer than 100 downloads](https://cluely.com/blog/virality). So make one link for each place (`?ref=x`, `?ref=linkedin`, `?ref=ph`) and count the sign-ups for each one, after a day and after a week. Then do more of what brings users.

## Output

Save `launch-video/post.md`:

```markdown
# Post: <product>
## X
<post>
### Answers
1. <…>
## <other places>
## First two hours
<table>
## Links to count
## The user must check
- <claims, names, permission to tag people>
```

Show the user your chosen first line and two others. Ask which one.
