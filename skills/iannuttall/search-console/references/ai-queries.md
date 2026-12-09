# Finding AI-style queries in Search Console

The patterns SEO Skill uses to find queries with the shape of AI Mode conversations and agent searches. They are a heuristic: Search Console does not label AI Mode or AI Overviews searches, and its Generative AI report has no queries.

## The kinds, in order

Lowercase and trim the query, then test the kinds in this order. The first match wins. Each pattern works in RE2, so you can paste it into an API `includingRegex` filter.

| Kind | What it catches | Pattern |
| --- | --- | --- |
| agent prompt | Text from an agent's instructions | `^(search the web for\|browse the web\|find sources)\|do not invent\|return the [0-9]+ most relevant\|include source urls\|context: location\|do not include location\|question: \|reply only with\|the model you are using` |
| tracker | A visibility tool's probe | `\. ?my location is \|\?\. ?my( \|$)\|^evaluate the .+ on ` |
| reply | A bare reply | `^(yes\|yeah\|yep\|ok\|okay\|sure\|yes please\|go on\|continue\|keep going\|tell me more\|why not\|how so\|really\|exactly\|show me\|and then\|thanks\|thank you\|got it\|what else\|anything else)[?!.,]*$` |
| follow-up | "What about …" | `^(what\|how) about .{1,40}$\|^(and\|so\|ok so\|okay so\|but) (what\|which\|how\|why) ` |
| operator | Search operators | `(^\|\s)-?(site\|before\|after\|intitle\|inurl\|intext\|filetype):\|"[^"]*" or "` |
| pronoun | A pronoun with nothing named | `\b(it\|its\|they\|them\|their\|this\|these\|those)\b`, then the checks below |
| chat | Chat phrasing | `\b(please\|can you\|could you\|give me\|show me\|tell me\|i want\|i need\|i have\|i am\|should i\|do i need\|is it worth\|help me\|walk me through)\b\|^(what\|how\|why\|is\|does\|can\|will\|would) (it\|that\|this\|they)\b` |
| long | Ten or more words, no other sign | `^(\S+\s+){9,}\S+$` |

(The `\|` in the table is a plain `|` in the pattern.)

## When a pronoun is a follow-up

A pronoun only counts when it points back at something said earlier. Count it when the query is under 10 words and none of these apply:

- It names the brand. The person said who they meant.
- The pronoun comes before a time word: "this week", "these days", "this morning".
- It is "it" in a time, weather or distance question: "is it raining", "what time is it now", "how far is it to …", "how long does it take to".
- It is "is it safe / legal / possible / normal / worth … to": a general question.
- It asks what a thing is: "what day is it", "is it a bank holiday" (but "is it a common name" still counts, because the thing isn't named).
- "It" means IT, information technology: "it support", "it manager salary", "career in it".
- "Its" after a word, such as "get its name", belongs to a noun in the same query.

## Noise to drop

Leave these out and count them: letters split by spaces ("s e o"), text with broken encoding (`&#39;`, `Ã©`, the replacement character), text pasted from a tool or an agent's own reply ("here are the …", "current state:"), and a model's instructions pasted as a search ("you are a …", "act as", "system:").

## Group and trail them

1. **Rewordings.** Group queries that share most of their meaning words (SEO Skill counts a share of 0.6 or more, weighting rare words higher). Name each group after its most-seen wording, and give its top page, impressions, clicks and position.
2. **Trails.** Pull date, query and page rows for the last 28 days of the window. A reply, follow-up or pronoun query is a turn. Two or more different turns on one page on one day make a trail. Rank pages by trails.
3. **Askable questions.** A chat or long query that starts with a question word (how, what, which, why, is, can, should …) or a request word (best, top, recommend, compare, looking for …), or ends with "?", and is 500 characters or less, stands on its own. Those are the ones to put to AI answer engines to see whether they cite the site.

## How to read it

- Some of these were typed by people, and Search Console hides rare queries, so every count is a floor.
- Search Console has no sessions, so a trail may join two people who asked on the same day.
- The useful output is the page: the trail queries are the questions it should answer near the top without being asked twice.
