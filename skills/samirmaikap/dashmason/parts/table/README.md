# Table

In this project: Soft, Sheet, Two-tone and Nest. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/table

Four designs for a list of orders, bookings or accounts. All take the same props, so you change the design by changing one import.

- `TableNest`: the headings are part of a frame that holds the sheet with the rows. A picked row lies on the sheet.
- `TableSoft`: every row is a soft block, and its round icon shows how far it is.
- `TableSheet`: one sheet with thin lines. A picked row comes forward.
- `TableTwoTone`: the first column is a block of colour, and the colour shows how far the row is.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { TableSoft } from './table/soft';

<TableSoft
  title="Orders"
  rowKey="no"
  columns={[
    { key: 'no', title: 'Order' },
    { key: 'customer', title: 'Customer' },
    { key: 'total', title: 'Total', type: 'money' },
    { key: 'status', title: 'Status', type: 'status', states: [{ name: 'Open' }, { name: 'Shipped', tone: 'done' }] },
  ]}
  rows={[{ no: '#4829', customer: 'Lena Fischer', total: 86, status: 'Open' }]}
  totals={['total']}
/>;
```

Your own colour: set `--ui-brand` on `<html>`, or on any element that also carries `data-theme`. Dark: `data-theme="dark"`.

What each design needs beside `theme.css`:

| Design | Files |
| --- | --- |
| Nest | `nest.tsx`, `nest.css`, `drawn.tsx`, `drawn.css`, `shared.tsx` |
| Soft | `soft.tsx`, `soft.css`, `shared.tsx` |
| Sheet | `sheet.tsx`, `sheet.css`, `shared.tsx` |
| Two-tone | `two-tone.tsx`, `two-tone.css`, `shared.tsx` |

## Props of the table

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `title` | `string` | required | The heading, and the name of the table for a screen reader. |
| `columns` | `Column[]` | required | See below. The first column says what the row is. |
| `rows` | `object[]` | required | Your data as it is. |
| `rowKey` | `string` | required | The key of a value that is different in every row. |
| `note` | `string` | the number of rows | Words at the top right, such as "6 of 142". Outside Soft, Sheet, Two-tone and Joined the picked rows take their place. |
| `sort` | `{ key, dir }` | none | Set it when your page keeps the order. `dir` is `asc` or `desc`. |
| `defaultSort` | `{ key, dir }` | none, in Chapters the first column | The order at the start, when the table keeps it by itself. |
| `onSort` | `(sort) => void` | none | Runs when the reader sorts. |
| `selectable` | `boolean` | `true` | Whether rows can be picked. |
| `selected` | `string[]` | none | The keys of the picked rows, when your page keeps them. |
| `defaultSelected` | `string[]` | none | The picked rows at the start. |
| `onSelect` | `(keys) => void` | none | Runs when the reader picks a row or lets go of it. |
| `totals` | `string[]` | none | Columns to add up. Soft, Sheet and Two-tone print them under the rows. The others have room for one, the leftmost, and add up what is picked. |
| `details` | `Column[]` | the other columns | Only for Joined: what the panel says about the row you picked. It may name values that have no column. |
| `locale` | `string` | `en-US` | The language and habits for numbers, dates and the alphabet. |
| `currency` | `string` | `USD` | The currency of every `money` column. |
| `labels` | `Partial<Labels>` | English | Every word that the table adds to yours, see below. |

Only one row at a time: `selected={keys} onSelect={(all) => setKeys(all.slice(-1))}`.

## Props of a column

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `key` | `string` | required | Where the value is in the row. |
| `title` | `string` | required | The heading. |
| `type` | `'text' \| 'number' \| 'money' \| 'date' \| 'status'` | `text` | How values are printed, sorted and cut into chapters. Numbers are numbers, dates are ISO strings such as `2026-12-19`. |
| `sortable` | `boolean` | `true` | Whether the heading sorts. |
| `states` | `{ name, tone, icon }[]` | none | For a status: every status in its natural order. `tone` is `open`, `now`, `done` or `bad`. |
| `wide` | `boolean` | `false` | Leaves the column out where the table has less than 640 px. |
| `render` | `(row) => ReactNode` | none | Your own content for the cell, such as a button of your own. The `key` has to be a field of the row all the same. |

A value that is missing, or that does not fit its type, is printed as "–" and always sorted last.

## Words

`labels` takes `empty`, `total`, `picked`, `none`, `pick(row)`, `count(rows)`, `summary(rows, sum)`, `under(limit)`, `between(from, to)`, `above(limit)`, and for the panel of Joined `all`, `together`, `more(rows)` and `hint`. The English ones are at the top of `shared.tsx`.

## How Chapters cuts

- Money and numbers: into about even parts, and each limit moves to a round number nearby. "Under $100", "$100 to $200", "$200 and more".
- Dates: by day, week, month or year, whichever is the shortest that does not cut too often. Weeks begin on Monday.
- Order and invoice numbers: "4820 to 4824", in steps of 1, 2, 5, 10, 20 and so on.
- Other text: by first letter, "A to H".
- Status: one chapter for each.

## What fits

- Soft, Sheet and Two-tone need 125 to 170 px for each column, depending on how long the words are: five short columns fit in 640 px, six in 750 px, five with long names in 840 px. In a narrower place the table scrolls sideways, so the last column is cut off until somebody does.
- In the demo four columns fit from 590 px and five from 710 px in Folders, Waves, Nest, Shelf, Crossroads and Thumb index. Longer words need more. Where the columns do not fit, the table scrolls sideways, with the first column too. `wide` columns leave under 640 px.
- Joined keeps 220 px for its panel, so give it 720 px and four columns, and put the rest into `details`.
- Waves and Thumb index show which rows have a status with the tone `done`. Without a status column every row looks the same.

## What it can not do

- It sorts the rows you hand in. For pages or sorting on a server, keep `sort` yourself and hand in the rows of that page. The table still sorts them again.
- It draws every row, so hand in a long list page by page.
- No heading that stays while you scroll down, no "pick all", no columns to drag, no filter.
- The first column of Soft, Sheet and Two-tone is the button that picks the row, so its `render` must not hold links or buttons.
- A date is printed as the day that is written. Turn times into the reader's time zone before you hand them in.
- No layout for languages that run from right to left.
- It needs a browser from the second half of 2024 or later, because of `light-dark()` and relative colours.
- Tested on Linux in Chrome, in Firefox and in WebKit, the engine of Safari. Not tested in Safari itself. React 18 was not tested.
