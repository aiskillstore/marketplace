# Matching pages, sentences and anchors

These are the text rules SEO Skill's `seo internal-links` uses when no model judges the links. Every number here comes from its code. Use them to script the method for a site of more than a few dozen pages, or to check a suggestion by hand.

## Terms

Turn any text into terms the same way everywhere:

1. Lower-case it, strip accents, join contractions ("don't" becomes "dont"), turn "&" into "and" and every other mark into a space.
2. Drop words of one character, bare numbers and English function words (a, an, and, the, of, to, in, for, with, how, what, your, our, can, more, most, very, about and the like).
3. Reduce each word to a plain form. Plurals become singular ("categories" to "category", "boxes" to "box"), then "-ing" off words longer than six letters, "-ed" and "-ly" off words longer than five, and "-er" off words of eight letters or more. "Following", "followed" and "follows" all become "follow".

## Page similarity (TF-IDF)

Build one vector per page from weighted term counts:

| Text | Weight per occurrence |
| --- | --- |
| Title, H1, words in the URL path | 3 |
| Meta description, H2 and H3 headings (first 8) | 2 |
| Each body sentence | 1 |

Keep each page's 300 heaviest terms. Across all pages in the run:

- `idf(term) = ln((N + 1) / (df + 1)) + 1`, where N is the number of pages and df the number of pages with the term.
- Each term's weight on a page is `(1 + ln(count)) * idf`.
- Divide by the vector's length to get a unit vector. Only terms on at least two pages can match, so keep the 100 heaviest shared terms per page.
- Similarity is the cosine (the dot product of the two unit vectors), 0 to 1.

Then adjust it for the target:

- Raw similarity below 0.08 means the pair is not a candidate.
- A target with fewer than three contextual links in is multiplied by 1.25.
- A target that is a news item, release note or changelog entry is multiplied by 0.6.
- A target that is the home page, a legal or utility page (privacy, terms, login, search, 404, thank-you), an about or company page, or a category, tag or archive hub is multiplied by 0, so it is never a target.

Keep the 8 highest adjusted scores per source page, ties broken by URL.

## The terms that name a target

A target's naming terms come from:

- Its title with the site-name suffix removed (everything after the last separator, such as a pipe or a spaced hyphen), its H1 and the last segment of its URL path. Weight 2.
- Words found only in its meta description. Weight 1.

Remove the site's own name (the first label of the host, so "example" for www.example.com) because every page carries it.

## Body sentences

Read sentences only from the page's main content. That is inside `<main>`, `<article>` or `role="main"`, or, when the page has none of those, the body outside `<nav>`, `<header>`, `<footer>` and `<aside>`.

Leave out, wherever they sit:

- Headings (a heading becomes the section label for the sentences under it).
- `<header>`, `<figcaption>`, `<blockquote>`, `<pre>`, `<button>`, `<select>`, `<script>`, `<style>`, `<svg>`, `<iframe>`.
- Blocks whose class or id contains hero, banner, jumbotron, masthead, cta or call-to-action (a heuristic).
- Any sentence containing inline `<code>`.

Split paragraphs into sentences at `.`, `!`, `?` or `…` followed by a capital or a digit. Keep a list item whole. Keep sentences of 25 characters and four words or more (10 characters for Chinese, Japanese, Thai and similar scripts), up to 500 characters each and 250 per page.

A sentence can take a new link when it has no link already, has at least six words, and is the first copy of that text on the page. Keep at most 150 such sentences per page.

## Sentence match

For each source sentence and target:

```
match = sum(idf(t) * weight(t) for naming terms t in the sentence)
      / sum(idf(t) * weight(t) for all naming terms t)
```

A sentence needs a match of at least 0.10 to hold the link. Keep the four best sentences per pair, earlier sentences first on a tie.

## Anchor phrases

Take every run of one to four words from a chosen sentence that:

- Stays inside one clause, with no comma, bracket or quote inside the phrase.
- Starts and ends on a word that is one of the target's naming terms.
- Contains at least one term from the target's title, H1 or URL (weight 2).
- Does not start or end on a function word or a bare number.
- Is a single word only when that word names the target and is capitalised mid-sentence, such as a product name.
- Is not a vague anchor (list below).

Score each phrase by the summed `weight * idf` of its naming terms, times `1 + (naming terms in the phrase / all naming terms)`, plus a little for rare words. Take 0.5 off a one-word phrase and 0.2 off a four-word phrase. Offer up to eight phrases per pair, shared across its sentences. The anchor must come from the sentence the link goes in.

## Vague anchors

A link whose whole text is one of these says nothing about the page it points at:

click here, here, read more, learn more, more, this, this post, this article, this page, link, website, check it out, see more, view, continue reading

## Caps and order

1. Score each suggestion as `adjusted similarity * (0.5 + sentence match)`. Sort best first, then by source URL and target URL, so the order never depends on crawl order.
2. Without a model, one sentence carries one new link at most, the best one.
3. At most three new links per source page in one run.
4. At most eight suggested links to any one target.
