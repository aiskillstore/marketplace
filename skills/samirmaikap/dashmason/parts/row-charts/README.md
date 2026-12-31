# Small charts for a table

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/row-charts

Three designs for a table in which every row has five small charts: its weeks, its stock, its share of sales, the days to deliver, and up or down. All take the same props, so you change the design by changing one import. The five small charts are also there on their own, for a table of yours.

- `RowChartsSoft`: every row is a soft block. The one you press opens and its charts grow.
- `RowChartsSheet`: one sheet. The row you press comes forward in light blue, larger.
- `RowChartsTwoTone`: the name stands in a block of its own, the charts beside it.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { RowChartsSoft } from './row-charts/soft';

<RowChartsSoft
  title="Best sellers"
  items={[
    { label: 'Linen bed set', weeks: [21, 24, 22, 27, 29, 28, 34, 33, 38, 42, 45, 47], stock: { left: 58, full: 120 }, share: 23, days: { fastest: 2, usual: 3, slowest: 6 } },
    { label: 'Stoneware mug, oat', weeks: [260, 248, 281, 290, 312, 305, 341, 372, 398, 410, 389, 391], stock: { left: 64, full: 600 }, share: 20, days: { fastest: 2, usual: 3, slowest: 5 } },
  ]}
/>;
```

Your own colour: set `--ui-brand` on `<html>`, or on any element that also has `data-theme`. Dark: `data-theme="dark"`.

## The five charts in a table of yours

```tsx
import { RowChartsChange, RowChartsDaysRange, RowChartsShare, RowChartsStockRing, RowChartsWeeks } from './row-charts/small';

<tr>
  <th scope="row">Linen bed set</th>
  <td><RowChartsWeeks weeks={[21, 24, 22, 27, 29, 28, 34, 33, 38, 42, 45, 47]} form="line" /></td>
  <td><RowChartsStockRing stock={{ left: 58, full: 120 }} /></td>
  <td><RowChartsShare share={23} most={23} /></td>
  <td><RowChartsDaysRange days={{ fastest: 2, usual: 3, slowest: 6 }} most={9} /></td>
  <td><RowChartsChange change={39} /></td>
</tr>;
```

Every one is as wide as its cell and says its numbers to a screen reader. They need `small.tsx`, `small.css`, `data.ts` and `geometry.ts`, nothing else.

| Prop | Of | Type | Default | What it does |
| --- | --- | --- | --- | --- |
| `weeks` | `RowChartsWeeks` | `number[]` | required | One number for each week, the oldest first. The last one stands beside the chart. |
| `form` | `RowChartsWeeks` | `'line' \| 'area' \| 'bars'` | `'line'` | How the weeks are drawn. |
| `currency` | `RowChartsWeeks` | `string` | none | Three letters, such as `EUR`. Then the numbers are money. |
| `stock` | `RowChartsStockRing` | `{ left, full } \| null` | required | What is left, and how much a full stock is. |
| `lowBelow` | `RowChartsStockRing` | `number` | `0.2` | Below this part of the full stock the ring is coral and says "low". |
| `share` | `RowChartsShare` | `number \| null` | required | In per cent. |
| `most` | `RowChartsShare` | `number` | `100` | The share that fills the bar. Give every row the largest share of your table. |
| `days` | `RowChartsDaysRange` | `{ fastest, usual, slowest } \| null` | required | In days. |
| `most` | `RowChartsDaysRange` | `number` | the slowest | The days at the right end. Give every row the slowest of your table. |
| `change` | `RowChartsChange` | `number \| null` | required | In per cent. |
| `bare` | `RowChartsChange` | `boolean` | `false` | Leaves the arrow out. |
| `large` | all five | `boolean` | `false` | Larger, with a few more words: "last week", and the fastest and the slowest days. |
| `locale`, `labels` | all five | | | As in the table below. |

Sizes and colours of the small charts can be set on any row around them, for example `--chart-height`, `--chart-figure`, `--chart-ring`, `--chart-main` and `--chart-rest`. The first lines of `small.css` list all of them.

## Props of the six designs

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `items` | `RowChartsItem[]` | required | Three to twelve rows. One, two and none work too. |
| `title` | `string` | `Best sellers` | The heading, and the name of the table. |
| `form` | `'line' \| 'area' \| 'bars'` | none | How the weeks are drawn. With it you steer the switch from outside. |
| `defaultForm` | the same | Seam `area`, Floors `bars`, the others `line` | How they are drawn at the beginning. |
| `onForm` | `(form) => void` | none | Is told when somebody uses the switch. |
| `selected` | `number \| null` | none | The place of the open row, counted from 0. With it you steer that from outside. |
| `defaultSelected` | `number \| null` | Soft, Sheet and Two-tone `0`, the others `null` | The row that is open at the beginning. Cask begins with the one in the middle. |
| `onSelect` | `(index: number \| null) => void` | none | Is told which row is open. |
| `lowBelow` | `number` | `0.2` | Stock counts as low when less than this part of the full stock is left. `0.2` is a fifth. |
| `locale` | `string` | `en-US` | The language and habits for numbers. |
| `currency` | `string` | none | Three letters. Then the numbers of the weeks are money. |
| `labels` | `Partial<RowChartsLabels>` | English | Every word the table adds to yours. `LABELS` in `data.ts` lists them all. |

| Field of an item | Type | What it does |
| --- | --- | --- |
| `label` | `string` | What it is. |
| `weeks` | `number[]` | One number for each week, the oldest first. Any number of weeks. |
| `stock` | `{ left, full } \| null` | What is left, and how much a full stock is. |
| `share` | `number \| null` | In per cent. |
| `days` | `{ fastest, usual, slowest } \| null` | In days. |
| `change` | `number \| null` | In per cent. Left out, it is worked out: the last four weeks against the four before. |

What is left out, or `null`, is not known: a dash stands in its place, and a screen reader says "no number".

## Files

| Design | Files beside `theme.css` |
| --- | --- |
| Soft, Sheet, Two-tone | `<design>.tsx`, `<design>.css`, `everyday.tsx`, `everyday.css`, `small.tsx`, `small.css`, `data.ts`, `geometry.ts`, `hooks.ts`, `letters.ts` |

## Good to know

- Press a row and it opens: its charts grow and say more. Press it again and it closes. On Cask it turns to the front instead, and there is always one in front.
- With the keys: Tab goes to the switch and then to the rows. Arrows go to the next row and open it, Home and End to the first and the last, Escape closes.
- Coral means one thing: look here. A row that falls, or stock that is low.
- The share, the days and the change of all rows are on one scale. The weeks of each row have a scale of their own, because 391 mugs and 47 bed sets do not fit on one. So compare the form of two lines, not their height.
- In a card under 720 px, Seam, Cask and Floors keep the names and put the five charts on two to five pages, with two buttons to turn them. Soft, Sheet and Two-tone show the weeks and the stock of every row, and all five charts of the open one.
- Two of them on one page do not disturb each other, and they work with server rendering.

## What it cannot do

- It does not sort, filter or load more. Give it the rows in the order you want.
- Not more than about twelve rows. Cask shows up to seven at once and says how many are on the back.
- The charts have no axis and no point you can hover. The number beside each one is the exact figure.
- Negative weeks are drawn as zero.
- The narrowest card is 340 px.

Time from the first to the last file: 1 hour 19 minutes, 16:53 to 18:12 UTC on 28 December 2026.
