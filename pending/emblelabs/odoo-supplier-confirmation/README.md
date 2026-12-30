# Supplier confirmation emails into Odoo with buyer approval

A distributor needs ten parts by January 11. The supplier promises eight, then corrects that to ten. While the buyer is reviewing the correction, someone negotiates a different price on the purchase order. Which terms should the buyer approve?

**What we saw in Odoo 19 Community.** Our test held the first approval because the supplier changed the split. It held the second because the buyer changed the price on the order. The next review showed a $3 increase. Accepting it once left ten units due in time, two a week later and none received.

[Compare the seven actions](actions.csv) · [Inspect the three saved purchase lines](lines.csv) · [Review the approval rules](review.py)

## Try the buyer exercise

Download this directory. With Python 3.10 or newer, run `python3 -B check.py` and `python3 -B test_review.py`. Both work offline with no extra packages. Give the same messages to each implementation team. Hold back the expected CSVs until you have their saved records.

| What changes | What purchasing should see | Saved order before tax |
| --- | --- | --- |
| Start with twelve units at $10 on January 8 | Requested date only | $120 |
| [Shipping dates](messages/dispatch.eml) or [cases](messages/case.eml) arrive | Ask for arrival dates and matching units | $120 |
| [Revision 1](messages/offer.eml) offers eight on time at $10.50 each | Two short for the build. The full order would cost $6 more | $120 |
| [Revision 2](messages/correction.eml) promises ten on time | Hold approval of revision 1 | $120 |
| Another buyer changes the unit price to $10.25 | Reopen review even though the supplier revision still matches | $123 |
| Approve the new comparison, then retry | Apply once. The increase is now $3 | $126 |

A screenshot of the last step hides both stale approvals. Compare the decision history with the order and its open stock moves. A supplier promising delivery is different from a warehouse receiving it.

## Check a separate export

The skill includes only the offline checker, its tests, the approval rules and sample records. There is no database runner in this folder. Developers can inspect the [separate Odoo 19 lab and setup requirements](https://github.com/emblelabs/odoo-receipt-replay/tree/main/supplier-confirmation-lab) outside the skill.

On macOS or Linux, use `python3 -B check.py /path/to/run` for a trusted local replay. Pick a real folder inside a directory you control, with no links to other locations. The checker reads only `actions.csv` and `lines.csv` from that folder. Each must be a regular UTF-8 file of at most 4,096 bytes. Keep the original headers, eight history rows including the starting state and three stock rows. The checker rejects missing or extra rows, wrong amounts, dates, receipts and stale approvals, even when the final total matches. It cannot authenticate an export.

## Integration boundaries

* Input is four local plain-text email fixtures with an exact grammar. The lab checks the PO number, item, unit, currency, total quantity and delivery dates. It never opens a mailbox. A sender string does not verify identity. Reading a PDF or free-form supplier reply requires a different test.
* The comparison uses one supplier, one item, USD, no discounts, three existing lines of eight, two and two, and no receipts. A buyer edit is scripted between preview and approval. The decision checks this proposal and the total units by date and price in the buyer's snapshot. It cannot protect against concurrent writers or changes outside those fields.
* The test creates an isolated order and edits unit prices and planned dates. The final SQL joins each line to its stock move and checks the deadline. It creates no incoming shipment receipt, sends no mail and never connects to a production instance. Human decisions and the incoming messages are simulated. The persisted order and stock moves are real sandbox records.
* If purchasing already reviews each update in Odoo and can see the current terms, try this exercise there first. For automated imports, require another test with two reviewers editing the same live draft in a sandbox before enabling writes.

Emble Labs builds custom approval workflows. [See a separate stale approval replay](https://emblelabs.com/tools/handoff-audit?utm_source=github&utm_medium=referral#revision) or [bring an order exception to a 10-minute pilot discussion](https://emblelabs.com/book?utm_source=github&utm_medium=referral&utm_campaign=supplier_confirmation). This is our own fictional lab exercise. It makes no customer or partner claim.
