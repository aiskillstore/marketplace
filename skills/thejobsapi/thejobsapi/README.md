# The Jobs API

Search The Jobs API for openings by title, city or remote status. Use for its free US job sample or when the user asks to search with their connected account.

## Try the local example

From this directory, use Python 3.10 or newer. The command below requires no credentials and makes no network requests.

```sh
python3 scripts/search.py --preview --title analyst --remote --limit 5
```

Review the preview before searching. Service logs may retain URL filters. Use job criteria only and leave out names, contact details and résumé text.

A listing claims North Labs but links to an unfamiliar hiring site. Show the hostname and label API-provided. Verify the same role and requisition through a source controlled by North Labs before crediting it as confirmed. If the hostname is misleading or unavailable, omit the link.

- [Instructions and source selection](SKILL.md)
- [Worked input and interpretation](references/workflow.md)
- [Destination checks](references/evidence.md)
- [Report layout](references/reporting.md)
