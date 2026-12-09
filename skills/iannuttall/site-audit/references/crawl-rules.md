# Crawl rules, severities and fix or review

These are the checks SEO Skill's crawler runs, with the severity it gives each one. **Fix** means the evidence shows a fault. **Review** means it is only a problem if the person didn't mean it, so ask before changing anything. Thresholds marked heuristic are SEO Skill's rules, not Google's.

## Crawl reach and responses

| Check | Severity | Fix or review | Notes |
|---|---|---|---|
| Crawl could reach only the start page | high | fix | No internal links in the HTML and no sitemap URLs. Every other finding covers one page. Rank it first. |
| Connection error (status 0) | high | fix | DNS, TLS, timeout or firewall. |
| Server error (5xx) | high | fix | Return 503 only for planned maintenance. |
| Client error (4xx) | high | fix | Correct for a removed page. Act only when links or the sitemap still point at it, or it went by mistake. |
| Broken internal link | high | fix | Internal link to a 404, 410, 5xx or failed URL. |
| Unknown URLs return success (soft 404) | high | fix | Three made-up paths: root, nested, `/.well-known/`. Passes only when all three return 404 or 410. |
| Redirect and canonical point at each other | high | fix | Often a site-wide trailing-slash rule. |
| Redirect chain | medium | fix | More than one hop. |
| URL redirects | low | review | One direct redirect can be intended. Fix when your own links, canonicals or sitemap use the old URL. |
| Crawler access blocked | medium | review | A firewall or challenge stopped the crawler. Doesn't prove Google is blocked, and blocked URLs can't support an all-clear. |
| Page looks like a sign-in gate | medium | review | A 200 showing a login form. Protected pages should answer 401 or 403 and stay out of the sitemap. |
| Slow response in this crawl | low | review | Over 2,000 ms of HTML response time in one request. A sample, not Core Web Vitals. |
| Large HTML response | low, high when main content is past the cut | fix | Over 2,097,152 bytes uncompressed. High when the first `<h1>` or `<main>` starts after the cut or in its last 10%, or over half the visible words sit past it (word split is heuristic). |
| No text compression | low | fix | HTML over 4 KB sent uncompressed. |
| Content needs JavaScript | medium | review | Raw content under 200 characters, rendered at least 500 and at least 3 times larger. |
| Near-empty main content | low | review | Under 10 words (heuristic). |

## Indexability and canonicals

| Check | Severity | Fix or review | Notes |
|---|---|---|---|
| Noindex (meta robots) | medium | review | Report as what the page says. `googlebot` noindex counts for Google. |
| X-Robots-Tag noindex | medium | review | Header can hide a page whose HTML looks indexable. |
| Snippets blocked (`nosnippet`, `max-snippet:0`) | medium | review | Keeps the page out of AI Overviews and AI Mode. Suggest `data-nosnippet` for parts. |
| Nofollow | low | review | |
| Blocked by robots.txt | medium | review | Never the fix for a removed page: Google must crawl it to see the 404. |
| robots.txt returns HTML | medium | fix | No rules, no Sitemap line. |
| Sitemap lists URLs on another host | high | fix | Includes `localhost` from a dev build. |
| Canonical invalid | high | fix | Not one absolute http or https URL. |
| Canonical declarations conflict | high | fix | HTML and `Link` header name different URLs. |
| Canonical outside the head | medium | fix | |
| Canonical streamed into the body | medium | review | |
| Canonical differs from final URL | medium | review | |
| Canonical chain | medium | fix | A canonical to a page that canonicalises elsewhere. |
| Canonicalized page | low | review | Fine when intended; then point links and sitemap at the target. |
| Canonical declared more than once | low | review | |
| Canonical is relative | low | review | |
| No canonical | low | review | |
| Duplicate content | medium | fix | Same main content on several URLs. |

## Links and structure

| Check | Severity | Fix or review | Notes |
|---|---|---|---|
| More than three clicks from the start URL | low | fix | Three is SEO Skill's number; Google gives none. Start from the home page. |
| No observed internal links (orphan) | low | review | Only as complete as the crawl. |
| Weak links to a valuable page | low | fix | Any clicks, 100+ impressions or 25+ sessions, and at most one internal link. |
| Broken external link | medium | fix | |

## Metadata and headings

| Check | Severity | Fix or review |
|---|---|---|
| Title missing or empty | high | fix |
| Duplicate title | medium | fix (counts only pages that are self-canonical or have no canonical) |
| Title may truncate | low | review (pixel width estimate) |
| Meta description missing, empty or duplicate | medium | fix |
| Missing H1 | low | fix |
| Multiple H1s | low | review |

## International

| Check | Severity | Fix or review | Notes |
|---|---|---|---|
| Malformed hreflang | low | fix | Valid: `x-default`, or a 2-letter language with optional 4-letter script and 2-letter region. |
| Repeated hreflang values | low | fix | |
| Missing self-reference | low | fix | |
| Alternate doesn't link back | medium | fix | Judge only alternates the crawl fetched. |
| No x-default | low | review | Only when the set has 2 or more entries. |
| www and bare domain both serve the site | medium | fix | Redirect one to the other with 301 or 308. |

## Other

| Check | Severity | Fix or review |
|---|---|---|
| Not served over HTTPS | medium | fix |
| Mixed content | medium | fix |
| HSTS missing | low | review |
| Viewport missing | medium | fix |
| Language missing | low | fix |
| Images lack alt | medium | fix |
| Oversized image candidates | low | review |
| Invalid JSON-LD | medium | fix |
| Required rich-result properties missing | medium | fix |
| No structured data | low | review |
| Universal Analytics tag still loaded | low | review (add GA4 and confirm Realtime before removing) |
| robots.txt blocks AI search bots | medium | review |
| No llms.txt, no Markdown copy | low | review (Google Search doesn't use either) |
| Markdown copy doesn't load; sign-in page links a Markdown copy | medium | fix |
| Open Graph and Twitter card tags missing | low | review |

## Ranking findings

SEO Skill scores each grouped finding: high 5,000, medium 1,200, low 100, plus weight for the number of affected URLs and for the affected pages' Search Console clicks, impressions and analytics sessions, plus a little for low effort. Reach problems go first regardless of score. Ties break by severity, then count, then rule name, so the order never depends on input order.
