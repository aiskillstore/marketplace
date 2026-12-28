# Preview and confirmation

Inspect UTF-8 CSV/TSV or XLSX with --sheet "Costs" and optional --header-row 2. Each row must be one SKU model. Check visible range, hidden rows, totals, formulas and duplicate headers. Export a values-only copy. Confirm ambiguous sources such as COGS, Amazon Fees, revenue, orders, ASIN or shipment totals with the seller. Never equate them with procurement, fulfillment, unit price, units, SKU or unit freight. Format long identifiers as text.

For aliases or bare rates copy source_hash, sheet, header_row and columns from preview.json into confirmed.json. Use source header names as keys. Remove unrelated columns, confirm each mapping and add confirmed=true only with consent. Pass --mapping confirmed.json to batch. See [schema](schemas/mapping.schema.json).

~~~json
{"source_hash":"replace with preview digest","sheet":"CSV","header_row":1,"confirmed":true,
 "columns":{"MSKU":"sku","Selling Price":"price","Cost":"fixed_total","Referral Fee %":"referral_rate","Ad Spend":"ad_value","Units Sold":"units"},
 "units":{"Referral Fee %":"points","Ad Spend":"total"},
 "defaults":{"currency":"USD","ad_mode":"fixed","basis":"actual"}}
~~~

Use fraction for 0.15, points for 15, percent for 15% or Excel percentage cells. Excel percent formatting already stores fractions. Normalize mixed columns before import. Use total only for confirmed same-period ad spend divided by units, rounded to 12 decimal places. For TACOS confirm rate mode. USD/EUR/GBP/AUD/CAD use .01, JPY uses 1. Other currencies require price_step. Supply up to 18 integer and 12 fractional digits, 10^12 units. Use decimal dots and conventional comma thousands. Blank marketplace, period and basis become unspecified. Repeated marketplace + period + currency + SKU rows require resolution. Split independently confirmed periods before reinspection.
