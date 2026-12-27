# Amazon Profit Analyzer by Kovimi AI

Estimate Amazon FBA and FBM contribution, margin, ROI and break-even prices. Compare promotions or review a CSV or Excel catalog using the costs you supply.

## Try one product

> I sell at $30 USD with a 15% referral rate, $16.50 in non-ad costs and $3 in ads per unit. What do I keep? What price gives me a 25% margin?

Estimated contribution is $6.00 per unit. Margin is 20.00%, ROI is 36.36% and the minimum break-even price is $22.95. A 25% margin requires $32.50 at the same costs.

Use the paid price after discounts. Provide ads per unit or as a share of all SKU revenue. ACOS alone needs the attributed share of sales. If a combined cost includes undisclosed ads, ROI is unavailable.

## Run locally

Open this folder in a terminal. Use Python 3.10+ or replace `python` with `py -3` on Windows. The following commands need only the standard library.

~~~sh
python scripts/main.py doctor
python scripts/main.py run --request assets/base.json --out runs/base
python scripts/main.py inspect --input assets/demo.csv --out runs/preview
python scripts/main.py batch --input assets/demo.csv --preview runs/preview/preview.json --out runs/batch --format csv
python scripts/main.py verify --run runs/batch --input assets/demo.csv
~~~

Use a fresh output path each time. If a directory already exists, use the returned `artifacts.directory` for the next step.

## Excel and CSV

For XLSX files, install the optional dependency with `python -m pip install openpyxl==3.1.5`. Inspect [demo.xlsx](assets/demo.xlsx) first, then use the same input and its preview with `--format xlsx`. The demo deliberately includes one zero price and one missing sales quantity. Review coverage before using totals. Rerun after edits.

See the [CSV template](assets/sku-template.csv), [mapping guide](references/mapping.md), [formulas](references/formulas.md) and [privacy limits](references/privacy.md).

## Privacy and support

Distributed under the [MIT License](LICENSE) by Kovimi AI.

The calculator scripts do not upload files, fetch fees or require a Kovimi account. Your AI host’s settings still apply.

[Installation guide](https://www.kovimi.com/tools/amazon-profit-analyzer) · [Online calculator](https://www.kovimi.com/tools/amazon-profit-calculator) · [Kovimi AI](https://www.kovimi.com/) · [Support](mailto:support@kovimi.com)
