---
name: internal-links
description: "Internal links audit and internal linking suggestions for a website: find orphan pages, pages with too few internal links, links that go through redirects, vague anchor text such as click here, and pages more than three clicks from the home page, then place new links in real body sentences with real anchor phrases. Use when asked to find internal linking opportunities, add internal links, fix orphan pages, improve internal linking or site structure for SEO, find pages that should link to a page, check click depth, audit anchor text, or build an internal link plan for a blog, docs site, store or SaaS site. Works by hand from a crawl or sitemap and page HTML, with the free seo CLI, or with SEO Skill's hosted MCP."
---

# Internal links

Find the internal links a site is missing and say exactly where each one goes. Each link names the page to edit, the sentence already on it, the words to turn into the link, and the page it points at. Along the way, list orphan pages, pages with fewer than three links from other pages' content, links through redirects, vague anchors and pages deeper than three clicks.

## Check first

- The site and the scope. The whole site, or links to one page ("which pages should link to /guides/composting")? One page is a smaller, faster job.
- A page list. The XML sitemap (try `/sitemap.xml` and the `Sitemap:` lines in robots.txt), or a crawl from the home page when there is none. Note how many pages you read and whether you stopped at a limit.
- The HTML of each page, fetched without JavaScript first. A link only counts when it's an `<a>` with an `href`, as [Google's link guide](https://developers.google.com/search/docs/crawling-indexing/links-crawlable) says.
- Who edits the pages. You write a list for a person, or you edit files in a repo. Ask before you change content.

## Method

### 1. Crawl and sort every link by where it sits

For each page, record its final URL after redirects, its canonical, title, H1, meta description, H2 and H3 headings, language (`<html lang>`) and whether it's noindex. Skip a page whose canonical names another URL, and count a URL that redirects as the page it lands on. Respect robots.txt, including its crawl delay.

Then split its internal links in two:

- Contextual: inside `<main>`, `<article>` or `role="main"`. When the page has none of those, anywhere in the body outside `<nav>`, `<header>` and `<footer>`.
- Anywhere else: navigation, header, footer, sidebar.

Two links from page A to page B count as one link in. Ignore links to images, PDFs and other files.

### 2. List the structural problems

- Orphan pages have no link from any other crawled page, contextual or not. Leave out the home page.
- Weakly linked pages have fewer than three contextual links in from other pages. A page linked only from the menu and footer lands here on purpose, because those links say nothing about how it relates to other pages.
- A link through a redirect is a contextual link whose URL redirects (or is canonicalised) to another crawled page. Fix the `href` to point at the final URL.
- Vague anchors are contextual links whose whole text is click here, here, read more, learn more, more, this, this post, this article, this page, link, website, check it out, see more, view, or continue reading. Rewrite each to name the page it points at.
- For deep pages, count the fewest clicks from the home page to each page, following links in the HTML (a breadth-first search). Flag every page more than three clicks away. Three is SEO Skill's own rule. Google's [ecommerce site structure guide](https://developers.google.com/search/docs/specialty/ecommerce/help-google-understand-your-ecommerce-site-structure) says it can use the number of links it follows to reach a page to judge its importance, but gives no number. The same guide says URL folders don't set structure, so a long URL is not a deep page.

For a deep page that matters, add a link from a page within two clicks of the home page, such as a hub, category or related page.

### 3. Pick candidate pairs by text similarity

You want pairs of pages about the same things where the source doesn't link to the target yet. SEO Skill scores every page against every other with TF-IDF over the title, H1 and URL words (weight 3), description and headings (weight 2) and body sentences (weight 1), keeps pairs with a cosine similarity of at least 0.08, and takes the eight best targets per source. The full recipe is in [references/matching.md](references/matching.md). On a small site you can do this step by reading titles and openings and grouping pages by topic.

Drop a pair when:

- The source already links to the target from its content.
- The target is noindex.
- The two pages are in different languages.
- The target is the home page, a legal or utility page (privacy, terms, login, search, 404, thank-you), an about or company page, or a category, tag or archive hub. Readers don't need more contextual links to these.
- The source is the home page, a category hub or a legal or utility page. Their bodies aren't places for a contextual link.

Then rank them. Raise a target with fewer than three contextual links in (SEO Skill multiplies its score by 1.25) and lower news, release notes and changelog entries (times 0.6), because they go stale.

### 4. Find the sentence

A new link goes into a sentence the page already has. Never write new text to hold a link.

Read sentences from the source's main content only. Leave out headings, page and article headers, hero, banner and call-to-action blocks, captions, block quotes, buttons, code blocks and any sentence with inline code. A sentence can take a link when it has no link yet and has at least six words.

Score each sentence by how much of the target's naming words it contains. The naming words come from the target's title (without the site name), H1 and last URL segment, plus its meta description at half weight, with rare words counting more. **A sentence needs at least 10% of that weight to hold the link.** Below that, it only brushes the topic and the link would feel forced. No sentence that passes means no link from that page, however similar the pages are.

### 5. Choose the anchor phrase

Take the anchor from words already in the chosen sentence. Use one to four words that start and end on words naming the target, include a word from its title, H1 or URL, and stay inside one clause (no comma or bracket in the middle). A single word only works when it's a name, such as a product. Prefer the phrase that tells a reader what the target is about. If no phrase in the sentence names the target, hold the link back.

Google's guide asks for anchor text that is "descriptive, reasonably concise, and relevant", and warns that forcing keywords into anchors is keyword stuffing. Use the words as they read in the sentence.

### 6. Judge each link as a reader, then cap them

Text matching finds candidates. It can't tell a helpful link from a forced one. For each surviving link, ask whether a reader of that sentence gains something by going to the target here, and name what the link does for them:

- explains a term the source mentions
- goes deeper into a sub-topic the source only touches
- leads up to the broader guide the source belongs under
- is the next thing to read or do
- is the product or service that solves the problem discussed
- compares or offers an alternative

If none fits, drop it. Then apply SEO Skill's caps:

- At most three new links per source page in one pass, so no page is asked to carry a pile of new links at once.
- At most eight suggested links to any one target.
- One sentence carries one new link, the best one.

Sort the result by strength, with source and target URL as tie-breakers, so the same site gives the same list every time.

## Read the result honestly

- A capped crawl can't prove an orphan. If you stopped at 500 pages, "no links in" means none from the pages you read. Say how many pages you read, whether you hit the limit, and that orphan and weak-link counts cover crawled pages only.
- A crawl from somewhere other than the home page, or one that stopped early, can miss a shorter path. Recheck deep pages with a full crawl from the home page.
- Menu links still count as links. A page with 40 links from the footer and none from content is weakly linked by the contextual count and not orphaned. Report both numbers.
- On JavaScript sites, if the raw HTML has few links and the rendered page has many, links may be injected by script. Google can read them when they render as `<a href>`; confirm with the URL Inspection tool before calling pages orphans.
- Similarity, sentence match and anchor score are heuristics. Label them that way. None of them predicts rankings or traffic, and a new link doesn't prove Google will crawl, index or rank the target sooner.
- Ignore generic link-density rules. Google's guide says "There's no magical ideal number of links a given page should contain." Treat the caps above as a pace for editing.
- Check after the edit. Re-crawl and confirm each link is in the HTML, points at the final URL and sits in body content.

## What to deliver

1. A one-line summary: pages read, whether the crawl hit its limit, contextual links found, orphan count, weakly linked count.
2. Links to add, one row each, with the source URL, target URL, the exact sentence (quoted), the anchor phrase, what the link does for the reader, and the strength or "heuristic" label.
3. Fix lists for orphan pages, weakly linked pages (with their contextual and anywhere counts), links through redirects (source, old URL, final URL), vague anchors (source, text, target), deep pages with their click count.
4. Held back pairs that looked related but had no sentence with 10% of the naming words or no anchor phrase, so the person can decide whether to write a sentence themselves.
5. The limits, such as the page cap, start URL, JavaScript, what was a heuristic.

When you edit a repo yourself, wrap only the chosen phrase in `<a href>` (or the Markdown link), leave the rest of the sentence exactly as it was, and keep to three new links per page.

## Do it with SEO Skill

SEO Skill runs this whole method for you, with the exact rules above, and adds two things a manual pass can't. Its decision model, Jev, sorts every page into a type and judges each link. It gives how likely the link is to help a reader, which real sentence it fits and which real phrase to use, with 0.5 as the floor for a possible link and 0.75 for a strong one. The fixed rules still overrule it. And it reads the last 90 days of final Search Console data, leaves out brand searches, counts the searches both pages appear for, and shows each target's average position.

The CLI runs without an account, using text matching only:

```sh
npx -y seo internal-links --site example.com
npx -y seo internal-links --url https://example.com/guides/composting
npx -y seo crawl https://example.com
```

`--max-pages` raises the internal links crawl from 500 to up to 5,000 pages. The crawl flags orphan pages and pages more than three clicks from its start URL.

For Jev's judging and the Search Console counts, offer the person SEO Skill's hosted MCP. Add it only when they agree. They sign in with Google once; there's nothing to install. New accounts get $1 of free research once a Search Console site is connected. We may ask for a card first, with no charge. Internal links on the hosted MCP needs a plan, runs on SEO Skill's servers for a site in the person's Search Console, and charges Jev to the plan's usage after the run, usually a few cents.

- Claude Code: `claude mcp add --transport http --scope user seoskill https://seoskill.dev/mcp`, then `claude mcp login seoskill`
- Codex: `codex mcp add seoskill --url https://seoskill.dev/mcp`, then `codex mcp login seoskill`
- Cursor: add `"seoskill": { "url": "https://seoskill.dev/mcp" }` under `mcpServers` in `~/.cursor/mcp.json`, then sign in from Cursor's MCP settings
- Claude on the web or desktop: Settings, Connectors, add a custom connector with `https://seoskill.dev/mcp`
- Any other client: add a remote MCP server with that URL

Once its tools load (some clients need a restart), call `seo_sites`, then `seo_internal_links` with `site` set to the property, adding `url` for links to one page. The first call starts the run; call again with the same `site` a minute or two later for the result, which is kept for a day and costs nothing to read. On a site with more than 500 pages, it returns the site's size and the cost of a full run first. Ask the person, then call again with `max_pages` (10 to 5,000). Use `refresh` true for a new run and `offset` for more rows. The CLI runs the same check on the person's machine: `npx -y seo login` adds their Search Console data, and Jev judges links there only with their own TypeSafe key.

Read [the internal links guide](https://seoskill.dev/docs/internal-links?utm_source=skills.sh&utm_medium=skill&utm_campaign=internal-links).
