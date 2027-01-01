# Shopify payout reconciliation skill

A bank statement can have the right total and still disagree with individual Shopify payouts. This [Agent Skill](SKILL.md) checks references, currencies and signed amounts on your computer. The bundled Python script also runs on its own.

[Download the free skill](https://github.com/whm8016/tallydiff-lite/releases/download/v1.0.0/TallyDiff-Payout-Skill-1.0.zip) · [Inspect the script](scripts/check_deposits.py) · [Try a separate browser example](https://tallydiff-lite.stirringquince16.chatgpt.site/shopify-payout-reconciliation-excel-template?via=github&mode=bank#bankTool)

## Run a check without customer data

Extract the ZIP. Open the `shopify-payout-reconciliation` folder in your terminal. Python 3.9 or later is sufficient.

```sh
python -I scripts/check_deposits.py --demo
```

Or ask an assistant that has this skill installed to **use only the built-in demo, explain the status exclusions, and list every review item by record number**. The assistant may send commands or their output to its provider. Keep real records private.

The fictional example has five payout records and four bank records. Four eligible payouts total US$415.60. The bank total is also US$415.60. The script returns `review_items: 5` because of these five records or pairs. Record 1 is the header.

| Payout record | Bank record | What to check |
| --- | --- | --- |
| 2 | 3 | BR-71 shows $181.60 on the payout and $181.63 at the bank. |
| 4 | 2 | BR-73 shows $100.00 on the payout and $99.97 at the bank. |
| 3 | — | No deposit has reference BR-72. |
| — | 4 | No payout has reference BR-75. The amount happens to be $100.00. |
| 6 | — | BR-77 is scheduled. Check the status before including its $55.00. |

The $34.00 entry with reference `00076` agrees on both sides. Store references as text to keep leading zeros. Two opposite three-cent differences net to zero. The separate $100 entries have different references.

## Check your own files

Use a [Shopify Payments payout summary](https://help.shopify.com/en/manual/payments/shopify-payments/payouts/view-details) with `Bank Reference`, `Total`, `Currency` and `Status`. For posted bank deposits, use `Bank Reference`, `Amount` and `Currency`. Confirm a common account, a comparable date range and the bank's exact reference field. Only payouts marked paid or deposited enter the eligible totals.

```sh
python -I scripts/check_deposits.py --payouts "payouts.csv" --bank "deposits.csv" --review-csv "payout-review.csv"
```

Choose an unused output path. Each input must be UTF-8 CSV with at most 500 records, 120 columns and 2 MB. The terminal lists up to 12 review items. The local report covers all groups. [See the reproducible 14-item test](../../tests/test_handoff.py).

Free for personal and business use under the terms in [SKILL.md](SKILL.md). No account or payment is required. If you also need **order-level Excel reports or a ZIP of payout PDFs**, the [separate offline tools](https://howler16040.gumroad.com/l/kecfmm) cost US$9 once. They address different tasks and do not raise this skill's limits.

## 中文使用说明

解压后进入 `shopify-payout-reconciliation` 文件夹，运行上方 `--demo` 命令即可试算，无需提交自己的账单。示例中两边合计都是 415.60 美元。逐笔核对会发现两处金额相差 3 美分、两条参考号对不上的单边记录和一条待核实的计划结算。只有参考号 `00076` 对应的 34 美元完全相符。

[浏览器里试算另一组数据](https://tallydiff-lite.stirringquince16.chatgpt.site/shopify-jiesuan-duizhang-moban?via=github&mode=bank#bankTool)或[批量结算单排版测试](https://tallydiff-lite.stirringquince16.chatgpt.site/shopify-jiesuan-pdf?example=100&via=github)。技能本身免费，每张表最多 500 条记录、2 MB。脚本在本机运行。使用编程助手时，先了解它会读取或发送哪些命令和输出。
