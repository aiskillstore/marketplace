---
name: shopify-payout-reconciliation
license: TallyDiff Lite. Free to run and study for personal and business use. You may share the output. The author retains copyright.
description: Match a Shopify Payments payout summary CSV to posted bank deposits using Bank Reference, currency and amount. Use for payment reconciliation, unmatched transfers and equal totals hiding discrepancies. Requires two local CSVs or the built-in fictional demo.
---

# Check Shopify payouts against bank deposits

Use the payout summary from **Finance → Payouts → Export**. Its `Bank Reference` is the bank-side key. Per-order transactions use `Payout ID` to group transfers and cannot substitute for the summary. See [Shopify's export fields and status definitions](https://help.shopify.com/en/manual/payments/shopify-payments/payouts/view-details) if the file type is unclear.

Use two files the user specifies on a machine they trust. Run the bundled Python 3.9+ script from this skill's folder. It has no third-party dependencies or network calls. The host agent may transmit command arguments and output. Prefer the aggregate summary and avoid printing raw CSVs or references in chat. If only a demo is requested, use the built-in data.

```sh
python -I scripts/check_deposits.py --demo
python -I scripts/check_deposits.py --payouts "payouts.csv" --bank "posted.csv"
```

## Check the scope

Use one store, business entity and bank account. Confirm the time window covers settlement delays. Include only relevant posted bank transactions, with credits positive. Do not infer bank posting from Shopify's status.

- Each UTF-8, comma-delimited file needs a header and 1–500 data records, at most 2 MB and 120 columns. Keep IDs as original text. Use signed plain amounts with at most two decimal places.
- Payouts require `Bank Reference`, `Total`, `Currency` and `Status`. Only `paid` and `deposited` qualify. Other statuses need separate review.
- Bank records need `Bank Reference`, `Amount` and `Currency`. For different names, specify the exact headers with `--bank-reference "Reference" --bank-amount "Credit" --bank-currency "CCY"`. If a bank status column is present, resolve any rejected posting codes with the user. A description containing several identifiers needs a verified reference field before matching.

## Report the findings

Report input counts, status exclusions, agreeing pairs, review counts and the relevant record numbers. Record 1 is the header. Quoted line breaks stay inside one record.

- The summary shows how many currency totals agree across eligible payouts and the supplied bank entries. Inspect individual references even when every total agrees.
- One unique, case-sensitive reference on each side can form a pair. An amount difference is the bank amount minus the payout total in that currency. Conflicting currencies have no numeric difference.
- Repeated or absent references, ineligible payouts and entries on just one side produce separate review items per unpaired record. A status exclusion can also be part of a duplicate group. Do not add the exclusion count to the review count.
- The terminal shows the first 12 review items. For a requested local report add `--review-csv "new-review.csv"`. It saves all results, source record numbers, comparable currencies and differences, omitting the references and original balances. Use a fresh path and keep the report private.
- Missing entries can reflect filters or settlement timing. Treat matches as agreement between supplied records. They do not prove receipt or authorize a transfer or journal entry.
