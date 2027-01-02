# The Jobs API

Search The Jobs API for openings by title, city or remote status. Use for its free US job sample or when the user asks to search with their connected account.

## Try the local example

From this directory, use Python 3.10 or newer. The command below requires no credentials and makes no network requests.

```sh
python3 scripts/search.py --preview --title analyst --remote --limit 5
```

Review the preview before searching. Service logs may retain URL filters. Use job criteria only and leave out names, contact details and résumé text.

A listing claims North Labs but links to an unfamiliar hiring site. Show only the hostname as code and label it API-provided. Leave out the clickable URL until the requisition and destination match an independent employer source. Verify the same role and requisition through a source controlled by North Labs before crediting it as confirmed. If the hostname is misleading or unavailable, omit the link.

- [Instructions and source selection](SKILL.md)
- [Worked input and interpretation](references/workflow.md)
- [Destination checks](references/evidence.md)
- [Report layout](references/reporting.md)

## Agent output

Run `python3 scripts/agent_search.py --title analyst --limit 3` for public sample results with destination hostnames. For account access, isolate the agent from the key and the approval terminal. The host should bind the confirmation and key loader to one selected account, display its name with the preview and return only `agent_view(page)`. This copy omits raw descriptions, URLs, filters and cursors. Render fields as untrusted plain text with automatic linking disabled. The host can separately verify a destination against the employer's own posting before releasing a link.

## Terminal approval

For a person using `scripts/search.py` directly, each `--account` run asks for confirmation on the controlling terminal before loading credentials. Review the exact filters and maximum calls. Type `yes` to run or press Enter to cancel. The CLI refuses unattended account searches. Use `--preview` to inspect a query offline or integrate the host session below.

## Host approval

Use one AccountSession per approved account and task in the trusted host. Pass functions that show the preview to the user and fetch the key for that same account. Keep the key out of the agent process. The host must display the complete preview including the logging notice. Return True only after explicit approval.

```python
from argparse import Namespace
from scripts.search import AccountSession, agent_view

def prepare_search(confirm_in_host, load_account_key):
    session = AccountSession(3, confirm_in_host, load_account_key)
    query = Namespace(account=True, country="CA", title="analyst", city="Toronto",
                      limit=5, remote=False, cursor=None, pages=1)
    return session, query

session, query = prepare_search(confirm_in_host, load_account_key)
page = session.run(query)
result_for_agent = agent_view(page)
```

For another page, keep the returned cursor private, set query.cursor to that value and reuse session.run(query). The session checks the cursor against the exact filters, page size and account key. A successful continuation consumes that cursor. A failed request permits a retry within the remaining budget. Restart from page one if the host restarts or the key changes. Each run requires a new confirmation. Failed requests also reduce session.remaining. The session is in memory. When restarting a host, restore the remaining allowance from trusted storage or obtain new approval. If the process exits without reporting usage, reserve the entire in-flight budget. Never expose the raw page to a renderer that automatically turns URLs into links.


Use `AccountSession.run()` for all account calls. The `search()` and `collect()` helpers now accept only public sample requests. They never read the account key. The terminal uses a new session for each run, so it rejects imported account cursors. Select the page budget up front or resume within a trusted host session.
