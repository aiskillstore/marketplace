---
name: youtube-seo-kit
description: Writes the YouTube Studio metadata for a video - title options, description with chapters, hashtags, tags and a pinned comment - around phrases people really type into YouTube search. A bundled script collects phrases from YouTube's own search suggestions and checks them one by one; a second one checks the finished pack against YouTube's limits (100-character title, 5,000-character description, 500-character tag list, chapter rules). Use it whenever someone is about to upload, publish or re-optimize a YouTube video and asks for a title, description, tags, timestamps, chapters, hashtags, keywords or YouTube SEO, even if they only paste a transcript and say "help me publish this", and when someone asks what people search for on YouTube about a topic.
license: MIT. The full text is in LICENSE.txt
compatibility: Node.js 18+ for the two bundled scripts (no packages, no account, no key). The phrase check needs network access to suggestqueries.google.com; without it the pack still gets written, with its phrases marked as unchecked.
metadata:
  version: "2.0.1"
  updated: "2026-12-25"
---

# YouTube SEO Kit

You can already write a good title. What you cannot know is how viewers word their search, and guesses sound just as sure as facts. YouTube's search box can tell you: its suggestions draw on what other people have searched for. This skill collects those phrases, checks each one, and builds the pack on them.

`<skill>` below is the folder this file is in.

## 1. Read the source

From the transcript, script or outline, note what the video really shows (with times if there are any), who it is for, and where those viewers are: the language and country decide which phrases are real. Ask only if you cannot tell what the video is about.

Look for things that will embarrass the user once it is public: a claim the video itself contradicts, a price or name that looks wrong, a link that is promised but was not given to you. Keep them for the reply, and keep doubtful claims out of the pack.

## 2. Get the phrases

```sh
node <skill>/scripts/search-phrases.mjs find "ukulele strings buzzing" "low g ukulele" --letters "restring ukulele"
node <skill>/scripts/search-phrases.mjs check "how to restring a ukulele" "ukulele string buzz fix"
```

- **find** with 5 to 10 seeds of two to four words: the task, the problem as a viewer would put it, the product names, the comparison, the beginner's question. `--letters` digs deeper into the one or two seeds closest to the video. Set `--lang` and `--country` when the viewers are not in the US.
- Pick 15 to 30 phrases **this video answers**: someone who typed the phrase should be glad to have landed here. Viewers who came for something else leave, and that is what YouTube measures.
- **check** those, together with wordings of your own. Only what it prints as `REAL` may be called a phrase people search for. `NOT OFFERED` proves nothing about demand; it means you have no evidence, so do not list it. The line shows what YouTube offers instead: often the better wording.
- Aim for 10 or more real phrases. If the topic has fewer, say so and list what there is. One wording for each search is enough; near-doubles only make the list longer.

Suggestions carry no numbers. Never show a search volume, a difficulty, a rank or "most searched", and do not read the order as a ranking. Someone who wants volumes can look the phrases up in Google Ads Keyword Planner, which counts Google searches, not YouTube's.

**No answer from the network** (exit code 3): if the agent's sandbox blocks it, ask the user to allow it and try again. If that is not possible, write the pack anyway, say plainly that the phrases are your guesses and were not checked, and list them as unchecked.

## 3. Write

- **Main phrase**: the real phrase this video answers best. Put it near the start of the title and in the first sentence of the description, word for word. If the sentence has to bend to fit it, take another real phrase; people click sentences, not keywords.
- **Titles**: one recommended and at least four others, each on a different real phrase or a different angle, so that testing them compares searches and not synonyms. The video must keep every promise early on.
- **Description**: the first two lines say what the viewer gets, since the rest is folded away. Below that put what is worth having in writing: the steps, settings, names and results from the video. YouTube matches searches against this text, and viewers come back for it. Real phrases go into sentences where they fit, never as a list, which YouTube's spam policy forbids. Then chapters, links with a word on each, the disclosure for affiliate links or sponsors (a sponsor also needs the paid-promotion box in Studio), and two or three hashtags at the end.
- **Chapters**: times from the user's material only. Without times, start with `00:00` and write `??:??` for the others; an estimate looks like a fact once it is pasted. No other time may stand above the list, since YouTube wants `00:00` to be the first one. Name each chapter by what it shows, in a real phrase where one fits.
- **Tags**: the real phrases that fit, names from the video, and a misspelling if people make it. YouTube says tags play a minimal role, so do not pad the list.
- **Pinned comment**: a question only someone who watched can answer, and the one link that matters.

Write in the user's language, and take claims and numbers only from what they gave you. If they asked for one part, such as titles, give that part.

## 4. Save and check the pack

Save one file, `youtube-metadata.md`, in the order things are pasted into Studio. Each field is a fenced block named by its info string, which is how the checker finds it:

| Info string | Content |
| --- | --- |
| `title` | the recommended title |
| `description` | the whole description with chapters and hashtags |
| `tags` | the tags, separated by commas |
| `pinned-comment` | the comment |
| `other-titles` | one title per line |
| `search-phrases` | the `REAL` phrases, one per line, the main one first |
| `unchecked-phrases` | instead of `search-phrases` when there was no network |

Everything around the blocks is up to you. Next to the phrases say where they come from (YouTube's search suggestions), the language, country and day, and which title aims at which phrase. Next to a field say what the user must still fill in. Leave out what helps nobody paste or decide.

```sh
node <skill>/scripts/check-metadata.mjs youtube-metadata.md --length 11:21
```

Fix every `ERROR` and look at each `WARN`. The script also shows where each phrase is used and which tags are not on the list. Without Node, go through `references/youtube-limits.md` by hand and say that you did.

## 5. Reply

Short, because the pack is in the file: the recommended title and why that phrase, how many phrases were confirmed (or that none could be), what the user must fill in or decide, and what you noticed in the video. Name the file.

`references/youtube-limits.md` has every limit and rule with its official source, for when the user asks or a finding needs explaining.
