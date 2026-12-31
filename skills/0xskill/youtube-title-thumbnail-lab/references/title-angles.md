# Title angles

A title and its thumbnail make one promise together. The title carries the words people search
for or the question that makes them curious; the thumbnail carries the picture and at most four
words. Write titles by angle so the variants really differ: YouTube's A/B test needs clearly
different options to find a winner (see `youtube-thumbnail-facts.md`).

## Contents

1. The promise inventory (do this first)
2. The angles
3. Rules for every title
4. Weak and strong
5. Choosing the titles to test

## 1. The promise inventory

Before writing any title, list what the video actually delivers, from the user's topic, outline,
script or notes:

- the result or answer (a number, an outcome, a verdict);
- the method or steps;
- the surprise, the mistake or the thing most people get wrong;
- the story (who, what changed, what it cost);
- proof shown on screen (a screenshot, a before / after, a test).

Every title and every thumbnail must point at one of these items. If a title needs something
that is not on the list, drop the title or mark it `[check: does the video show X?]` and ask
the user. A title that promises what the video does not deliver breaks YouTube's spam policy on
misleading titles and makes viewers leave early, which loses the A/B test anyway (it is decided
by watch time).

## 2. The angles

Use at least three; five is better. Two to three titles per angle.

| Angle | What it does | Pattern (adapt, do not copy) | Fits |
| --- | --- | --- | --- |
| Result / number | Leads with the concrete outcome or figure the video shows | "I [did X] for [time]: [result]" · "[Number] [things] that [outcome]" | experiments, challenges, listicles |
| How-to (searchable) | Matches what people type into search | "How to [task] ([qualifier])" · "[Task] for beginners: [scope]" | tutorials, evergreen topics |
| Curiosity gap | Names the payoff but holds back the answer | "The one [thing] I [changed / stopped]" · "What [time] of [activity] taught me" | stories, reveals |
| Contrarian | Challenges a common belief the video actually argues against | "Stop [common habit] (do this instead)" · "Why [popular advice] didn't work for me" | opinion, myth-busting |
| Mistake / warning | Promises to save the viewer from an error | "[Number] [topic] mistakes that [cost]" · "Don't [action] until you [check]" | tutorials, reviews |
| Story / personal | A person, a stake, a change | "I [bold action]. Here's what happened" · "How [person] went from [A] to [B]" | vlogs, case studies |
| Comparison / verdict | Two options and a decision | "[A] vs [B]: which [criterion]?" · "I tried [A] and [B] for [time]" | reviews, buyer guides |
| Question | Asks what the viewer is already wondering | "Is [thing] worth it in [year]?" · "Can you really [claim]?" | reviews, explainers |

Searchable titles (how-to, comparison, question) reach people looking for the topic; intriguing
titles (curiosity, contrarian, story) reach people browsing. YouTube's own tips name both kinds;
a test set should usually include one of each.

## 3. Rules for every title

- **Hard limit:** at most 100 characters, no `<` or `>`. `scripts/check-titles.mjs` enforces it.
- **Front-load:** the words that matter (topic keyword, number, result) in the first 50-60
  characters. This is guidance (YouTube only says viewers may see part of a title), so call it
  that.
- **Specific beats vague:** a number, a time span, a named tool, a concrete outcome, but only
  if it is on the promise inventory.
- **Natural keyword:** use the phrase people would search for once, in plain words.
- **Limit ALL CAPS and emoji** (YouTube's tip): one emphasised word at most; no emoji unless the
  channel uses them.
- **Branding and episode numbers at the end**, if at all.
- **Do not repeat the thumbnail text.** The title explains; the thumbnail shows. If the
  thumbnail says "$14", the title can say what it bought ("A Hand-Tool Step Stool From One Board").
- **Same language as the video.**
- **Count characters, do not guess.** Write each count in brackets after the title and run the
  checker; it flags counts that are wrong.

## 4. Weak and strong

| Weak | Why | Stronger (when the video delivers it) |
| --- | --- | --- |
| My Weekend Project | No promise, no keyword | I Built a Step Stool From One $14 Board (Hand Tools Only) |
| You WON'T BELIEVE What Happened!!! | Vague, shouting, could be anything; reads as clickbait | The Wedged Joint That Holds Without Screws or Glue |
| 10 Tips | No topic | 10 Hand-Plane Tips for Flatter Boards (Beginner Friendly) |
| The BEST Knife Ever (Not Clickbait) | Unprovable superlative; the disclaimer signals the opposite | I Used a $20 Knife for a Month: Is It Enough? |
| How I Made $50,000 in One Week | Fine only if the video shows it; otherwise misleading | (drop it unless the user's material shows the number) |

## 5. Choosing the titles to test

From 10+ titles, pick up to three to pair with the three thumbnail concepts:

1. Each from a different angle.
2. Each matches its thumbnail's idea (the pair tells one story) without repeating its words.
3. The one you would publish without a test goes first: if the test ends "Inconclusive",
   YouTube keeps the first option uploaded.
4. If the user wants to learn what the picture does, keep one title and test the three
   thumbnails ("Thumbnail only"); if they are unsure about both, test three title-and-thumbnail
   pairs ("Title and thumbnail").
