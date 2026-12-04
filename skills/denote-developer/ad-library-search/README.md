Powered by [Denote](https://denote.net/).

# Ad Library Search

Compare ads for the same keyword across mobile games, utility apps and ecommerce. Each category has its own relevance ranking, so the report keeps the three result groups separate.

## Try it with an agent

Install the `ad-library-search` skill in your agent host. Create a personal API key in [Denote workspace settings](https://denote.net/workspace/setting) and add it to the host’s private secret settings as `DENOTE_API_KEY`. Access follows your Denote subscription. The skill uses Python 3 and its standard library.

Example request:

> Compare “AI photo” across the three categories and show how many advertisers appear on the first page.

The agent returns a short conclusion, a table with creative and advertiser counts for the returned page, and a clickable HTML report. The report can filter the loaded cards by advertiser, title or ad copy. Open a card for its Overview, Data Trend and Related Ads. The report links to the Denote workspace when detail data is unavailable.

## Run locally

With `DENOTE_API_KEY` configured in your environment, run these commands from the skill directory:

```sh
python3 scripts/search.py "AI photo" > results.json && python3 report.py results.json report.html
```

Open `report.html` in a browser. Each category returns up to ten creatives per page. Use `--page 2` to continue when the response reports `has_more`. Add `--category game`, `--category tools` or `--category ecommerce` to limit the general search. Counts describe the current page. Search rankings are by relevance.

## Report access

Opening a detail requests data from Denote. Search results and the generated report may contain temporary tickets that grant read access to individual creatives for up to 24 hours under the issuing account’s plan. Share the report with its intended recipient. Run the search again to refresh expired detail access. The renderer keeps your personal API key out of the HTML.
