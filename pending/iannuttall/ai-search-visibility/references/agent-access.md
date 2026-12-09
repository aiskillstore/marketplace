# What AI agents can read

`npx -y seo crawl https://example.com` checks all of this with no account. Add `--json --output crawl.json` to keep the result.

## AI bots in robots.txt

Read the rules for each bot by name and report the two groups apart. Blocking a training bot is a choice about training. Blocking a search bot keeps the site out of that assistant's answers.

| Purpose | User agents the crawl checks |
| --- | --- |
| Search and user fetches | OAI-SearchBot, ChatGPT-User, Claude-SearchBot, Claude-User, PerplexityBot, Perplexity-User, DuckAssistBot, MistralAI-User, Meta-ExternalFetcher, Applebot, Bingbot |
| Training | GPTBot, ClaudeBot, Google-Extended, Applebot-Extended, Meta-ExternalAgent, CCBot, Bytespider, cohere-ai |
| Other | Amazonbot, Diffbot |

A named group such as `User-agent: GPTBot` replaces the `*` rules for that bot, so read every group. A firewall that answers bots with 403 or a challenge page blocks them whatever robots.txt says.

Google-Extended doesn't control AI Overviews or AI Mode ([Google's crawler list](https://developers.google.com/search/docs/crawling-indexing/google-common-crawlers#google-extended) says it doesn't affect inclusion in Search). For those, Google's [AI features guide](https://developers.google.com/search/docs/appearance/ai-features) says a page must be indexed and able to show with a snippet, so `nosnippet` or `max-snippet:0` keeps it out. Use `data-nosnippet` on a part of a page to keep only that part out.

## Agent-readable files

- `/llms.txt`: whether it exists and whether its links load (the crawl checks the first 20).
- Markdown copies: a `rel="alternate"` link to a Markdown version, or Markdown served for a request with `Accept: text/markdown`. A page that needs a sign-in and still links to a copy is reported.
- Files under `/.well-known/`, such as an agent skills index (`/.well-known/agent-skills/index.json`), an MCP server card (`/.well-known/mcp/server-card.json`), an API catalog and OAuth metadata, plus `/openapi.json`.
- The `Content-Signal` and `Link` headers.

None of these change Google rankings. Google says its Search, AI features included, [doesn't use llms.txt or Markdown files](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide#mythbusting), and that keeping them for other services neither helps nor harms Google visibility. They decide how easily ChatGPT, Claude and other agents can read and quote the site.

## Read missing and unreachable apart

A file that timed out, failed DNS, returned 401, 403 or 429, or served a challenge page is unreachable or blocked, not missing. Only another 4xx answer, such as 404 or 410, means it isn't there. Never tell the person to add an llms.txt the crawl couldn't reach.
