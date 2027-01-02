# Which remote engineering roles have a usable API-provided link?

Fictional example for practice.

Run `python3 scripts/agent_search.py --remote --title engineer --limit 3` only for a requested US sample. Results change daily. Suppose A appears twice and has an HTTPS link supplied by the API, B has no usable URL and C requires monthly visits. Show A once with only its destination hostname as code and the label API-provided, flag B for verification and show C with the travel requirement. Use the [shortlist](../assets/shortlist.md) and keep missing salary unknown.

## Account filters and continuation

Resolve country access before applying regional filters. A city name alone may match multiple regions. Combine a title with a confirmed region, then inspect the returned locations. Keep the same query when passing a continuation cursor. Use a bounded page budget and never treat a partial page sequence as a census.

## Troubleshooting

- On a missing key, check the environment locally. Never paste credentials into chat.
- On a rejected filter, check its spelling and mode against `python3 scripts/agent_search.py --help`. Never silently broaden the query.
- On throttling, retain completed records. Wait for Retry-After and resume with the same filters only if the remaining budget allows it.
- For zero matches, state the sample size and filters. Ask before changing market or mode.

## What would a two-page Ottawa search send?

Run this offline from the skill folder.

```sh
python3 scripts/agent_search.py --preview --account --country CA --region ON --city Ottawa --pages 2
```

Compare with the [expected result](cases/expected.json). Check that Ontario is encoded as province ON and the country is CA. The budget is at most two requests. Previewing makes zero requests and does not certify account access.
