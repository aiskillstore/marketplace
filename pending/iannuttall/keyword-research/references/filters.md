# Filters and the clustering worksheet

These are the exact rules SEO Skill's code applies, so a list built by hand matches one built with its tools.

## Search Console queries that aren't keywords

Before you size a site's queries in a keyword tool, leave these out and count each kind you dropped:

| Leave out | Why |
| --- | --- |
| Queries containing a brand name | Brand demand is reported apart from non-brand |
| More than 80 characters or more than 10 words | Google Ads, where most volumes come from, won't take them |
| Characters other than letters, digits, spaces and `' ’ . & -` | Same reason |
| Search operators such as `site:`, `before:` or `"a" or "b"` | Someone checking the index |
| Bare domain names, pasted snippets of a page, spam | Nobody repeats these as a search |

Merge the same query across pages. Add impressions and clicks, take the impression-weighted average position, and keep the page with the most impressions as its top page. Sort by impressions, highest first, then alphabetically so ties never change order.

## Domains that aren't competitors

These rank for almost every topic, so leave them out of a competitor list and say you did. They are youtube.com, facebook.com, wikipedia.org, reddit.com, quora.com, instagram.com, linkedin.com, x.com, twitter.com, pinterest.com, tiktok.com, amazon.com, google.com, medium.com, github.com, plus the site itself and its subdomains.

Publishers and review sites with "best X" lists are link and citation targets. List them apart.

## Cluster worksheet

Search each keyword in the same country, on the same device, on the same day. Write down the top 10 organic result URLs (full address, path included). Work down the list in volume order.

| # | Keyword | Volume | Top 10 URLs | Shared with cluster 1's first | Shared with cluster 2's first | Cluster |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | invoice app for freelancers | 1,300 | a, b, c, d, e, f, g, h, i, j | (first) | | 1 |
| 2 | freelance invoicing software | 880 | a, c, d, k, l, … | 3 | | 1 |
| 3 | invoice template freelancer | 720 | m, n, o, a, … | 1 | (first) | 2 |
| 4 | free invoice app freelancers | 390 | b, e, f, h, … | 4 | 0 | 1 |

- Join the first cluster whose first keyword shares 3 or more of the 10 pages.
- Compare with the cluster's first keyword only.
- Fewer than 3 shared with every first keyword: start a new cluster.
- List clusters with the most keywords first; ties keep the order they were made.

A shortened URL such as `example.com › blog › …` can't be compared. Open the result to get its address, or count it as not compared and say how many you couldn't compare.

When the site already gets impressions for two of the keywords, check Search Console too. Queries that land on the same page of the site are steadier evidence of one topic than a single pull of live results.
