# Search and filters

In this project: Soft, Sheet, Two-tone and Nest. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/search

Four designs for a search field with filters, and the rows it finds. All take the same props, so you change the design by changing one import.

- `SearchNest`: every filter is a wall round the rows it lets through.
- `SearchSoft`: every filter that is on is a small block with a deep round icon.
- `SearchSheet`: search line, filters and rows are one sheet.
- `SearchTwoTone`: a filter is two joined blocks: what it is about, and what you chose.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { SearchSoft } from './search/soft';

<SearchSoft
  title="Orders"
  label="Search orders"
  placeholder={['Name, number or city', 'Name or city', 'Name']}
  rowKey="no"
  rows={orders}
  columns={[
    { key: 'no', title: 'Order', search: true },
    { key: 'customer', title: 'Customer', search: true },
    { key: 'city', title: 'Ship to', search: true },
    { key: 'payment', title: 'Payment', choices: ['Paid', 'Pending', 'Failed'] },
    { key: 'total', title: 'Total', type: 'money', choices: [{ name: 'Over $100', test: (order) => order.total > 100 }] },
  ]}
/>;
```

Your own colour: set `--ui-brand` on `<html>`, or on any element that also has `data-theme`. Dark: `data-theme="dark"`.

What each design needs beside `theme.css`:

| Design | Files |
| --- | --- |
| Nest | `nest.tsx`, `nest.css`, `line.tsx`, `line.css`, `shapes.ts`, `shared.tsx` |
| Soft | `soft.tsx`, `soft.css`, `card.tsx`, `card.css`, `shared.tsx` |
| Sheet | `sheet.tsx`, `sheet.css`, `card.tsx`, `card.css`, `shared.tsx` |
| Two-tone | `two-tone.tsx`, `two-tone.css`, `card.tsx`, `card.css`, `shared.tsx` |

`icons.tsx` holds the icons of the demo. The files that begin with `demo` or `check` are not needed in your project.

## Props

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `title` | `string` | required | What the rows are. It is the `<h3>`. |
| `columns` | `Column[]` | required | What a row shows, and what you can search and filter by, see below. |
| `rows` | `Row[]` | required | All rows. The search takes away what does not match. |
| `rowKey` | `string` | required | The column that is different in every row, such as the number of an order. |
| `nameKey` | `string` | the first column with `search` that is not `rowKey` | The column that names the row. It is written in strong letters. |
| `label` | `string` | `Search` | The name of the field. Two-tone and Headline only say it to a screen reader. |
| `placeholder` | `string \| string[]` | none | What stands in the empty field. Of several, the first one that fits. |
| `value`, `defaultValue`, `onChange` | `string` | `''` | The typed words. |
| `filters`, `defaultFilters`, `onFilter` | `Record<string, string>` | `{}` | The filters that are on: the key of a column and the name of a choice, `{ payment: 'Paid' }`. |
| `selected`, `defaultSelected`, `onSelect` | `string \| null` | `null` | The key of the row that was pressed. |
| `open`, `defaultOpen`, `onOpenChange` | `string \| null` | `null` | The key of the column whose choices are open. `#add` is the list of filters you can add, `#on` the list of those that are on. |
| `loading` | `boolean` | `false` | The rows are still on their way. |
| `error` | `string` | none | What went wrong, such as "The orders did not load". |
| `onRetry` | `() => void` | none | The button "Try again" under `error`. Without it there is none. |
| `name` | `string` | none | The name of the field in a form. Every filter that is on is sent along under the key of its column. |
| `locale` | `string` | `en-US` | The language and habits for numbers, money and dates. |
| `currency` | `string` | `USD` | The currency of a column of the type `money`. |
| `labels` | `Partial<SearchLabels>` | English | The words that the search writes itself, see below. |

Leave out `value`, `filters`, `selected` or `open` and the search keeps them itself.

| --- | --- | --- |
| `key`, `title` | `string` | The name of the value in a row, and the name you read. |
| `type` | `'text' \| 'number' \| 'money' \| 'date' \| 'status'` | How the value is written. Dates are ISO strings. Soft, Sheet and Two-tone show the `status`, and the first `money` or `number`. |
| `search` | `boolean` | The typed words are looked for in here. |
| `choices` | `(string \| { name, icon?, test? })[]` | What you can filter by. A word stands for the rows that have exactly this value. `test(row)` decides for itself, such as "Over $100". |
| `icon` | `ReactNode` | Stands beside the filter in Soft, Sheet and Two-tone. It takes its colour from `currentColor`. |
| `wide` | `boolean` | Leave the column out where the table has less than 720 px. Its filter stays. |

## Words

`labels` replaces any of these. The names in brackets are filled in for you. Name your own things here: `{ one: '1 order', many: '{count} orders', zero: 'no orders', nothing: 'No orders found' }`.

```ts
{ one: '1 row', many: '{count} rows', zero: 'no rows', of: '{count} of {all}', found: '{rows} found', nothing: 'Nothing found',
  inWay: '{what} is in the way. Without it, {rows}.', bothInWay: 'More than one filter is in the way.',
  takeOff: 'Take off {what}', clear: 'Clear all', wipe: 'Clear the text', add: 'Add a filter', addShort: 'Filter',
  filterBy: 'Filter by', back: 'Back to all filters', canAdd: 'Filters you can add', areOn: 'Filters that are on',
  oneOn: '1 filter on', manyOn: '{count} filters on', shortOn: '{count} on', on: 'on', more: 'Show {count} more',
  searching: 'Searching', stillSearching: 'Still searching', notLoaded: 'Not loaded',
  kept: 'Your words and filters are still here.', again: 'Try again' }
```

## Good to know

- Every typed word has to stand somewhere in the columns with `search`. Capitals and accents do not matter.
- Every choice says how many rows it would leave. One that leaves none cannot be pressed.
- Nothing found: the search names the one filter, or the words, without which most rows come back, and takes it off with one press.
- Keys: the down arrow goes from the field into the rows, Escape closes, then clears the words. In a list the arrows, Home and End move.
- When there is little room, the filters you can add go behind one button, then the ones that are on do too. No word is cut.
- Column puts the columns without `choices` to the left, so that every filter can stand on its own column.
- Soft, Sheet and Two-tone show six rows and a button for the rest.

## What it cannot do

- It finds rows that are in the browser. For a search on a server hold `value` and `filters` yourself and hand in the rows. They are filtered once more in the browser, so the columns with `search` have to hold the words.
- One choice for each filter, and no range of dates or prices.
- Folders, Nest, Fold, Fuse, Level, Column and Headline need at least 528 px. There is room for about eight columns, and for five below 720 px: give the others `wide`. For a phone use Soft, Sheet or Two-tone, which fit from 340 px.
- No sorting and no pages. For that take a table.
- It needs a browser with `light-dark()`, container queries and nested CSS: Chrome 123, Safari 17.5, Firefox 128 or newer.
