# Choosing and recording the AI question set

## How many questions

Draft about 30. Fewer than 20 gives a share too rough to follow: at 10 questions a share can be off by about 14 points, at 20 by about 10, at 30 by about 8. Each extra intent narrows the margin. A rewording of a question you already have doesn't, it only adds cost.

## Where the wording comes from, in order

1. Search Console queries shaped like AI conversations. Look for chat phrasing ("can you", "should i", "is it worth"), ten or more words, search operators such as `site:`, and follow-ups with nothing named ("how much is it", "do they ship to canada"). This is a pattern match on the query text: Search Console doesn't mark which searches came from AI Mode. Keep the askable, unbranded ones.
2. Long searches of five words or more, reworded as a question only when they read as a search.
3. The People Also Ask questions Google shows for the business's tracked searches.
4. Reddit and forum threads in the category, and questions customers ask support or sales. Only the person knows the last ones, so ask.

## Leave out

- Searches that use the brand's name in another sense, such as a film or theatre search for a brand named after an ordinary word.
- Pasted prompts and agent text ("search the web for", "return the 10 most relevant").
- Bare follow-ups such as "yes" or "are they free".
- Questions about the business by name. Those go in the separate facts check (see [cited-pages-and-facts.md](cited-pages-and-facts.md)).
- How-to questions. They show who teaches the topic, and the question set is about who gets recommended.
- Persona prompts that read like another visibility tool's test, such as one with far more impressions than the site's other long searches.
- A second wording of an intent you already have. Keep the wording buyers use most.

## Keep the set fixed

Group the draft by intent, show each question's source and impressions where it has them, and get the person's approval. Save the approved set somewhere every later check reads, such as an `## AI questions` list in a business context file. Add new questions after the existing ones and never reword a saved one. A changed set, or a different country, starts the comparison again.

## Recording sheet

One row per question, engine and sample:

| Date | Country | Question | Engine | Sample | Result | Cited URL | Mentioned as | Competitors cited or mentioned | Order of first mention | Other sites cited | ChatGPT searches |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12-09 | us | what is the best crm for a small team | chatgpt | 1 | mentioned | | Example | example.org (cited) | example.org, example.com | g2.com, reddit.com | "best crm small team 2026" |

Result is one of cited, mentioned, neither, no answer. Leave a row out of the shares when you couldn't get the answer at all, and say how many were left out.

For ChatGPT, "none" in the searches column means it answered from memory without searching. The other three engines don't show their searches, so write "not available" there, never "none".
