# Loading

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/loading

Three designs for a table or a row of figures that is not here yet. What has arrived is already in its place, what is still to come has a place, and nothing jumps when it comes. All take the same props, so you change the design by changing one import.

Seven show the way the rows come in, for a table and for a row of figures:


Three are for every day, for a table:

- `LoadingSoft`: every row to come is a soft block with an empty round sign.
- `LoadingSheet`: a ruled sheet with bars, and one coloured line across it that says what is going on.
- `LoadingTwoTone`: every row is two joined blocks, and the line that says what is going on is one of them.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { LoadingSoft } from './loading/soft';

<LoadingSoft
  title="Orders"
  columns={[
    { key: 'no', title: 'Order' },
    { key: 'customer', title: 'Customer', width: 2 },
    { key: 'total', title: 'Total', type: 'money' },
  ]}
  rowKey="no"
  rows={orders}
  total={6}
  unit={{ one: 'order', other: 'orders' }}
  loading={isLoading}
  error={hasFailed}
  onReload={load}
/>;
```

Hand in the rows as they come: all at once, or one after the other. `loading` goes to `false` when no more will come. If you know how many there will be, say so with `total`, and the design counts down.

A row of figures, in the seven drawn ones: hand in all of them from the start, and leave out the `value` of each that is not here yet.

```tsx
<LoadingSoft
  title="Today"
  figures={[{ label: 'Revenue', value: 18420.5, format: 'money', note: 'Up 6.2%' }, { label: 'Orders' }, { label: 'Return rate', format: 'percent' }]}
  loading
  onReload={load}
/>;
```

Your own colour: set `--ui-brand` on `<html>`, or on any element that also has `data-theme`. Dark: `data-theme="dark"`.

What each design needs beside `theme.css`:

| Design | Files |
| --- | --- |
| Soft, Sheet, Two-tone | its own `.tsx` and `.css`, `everyday.tsx`, `everyday.css`, `shared.ts` |

## What happens when

- **The first 0.3 seconds:** nothing is shown, but the place is kept. A quick load does not flicker.
- **Then:** the design shows what is here and what is still to come, for at least half a second, so nothing flashes by.
- **After twice the usual time** (`usual`, so after 4 seconds): it says that it is slow, and "Try again" is there.
- **It broke off** (`error`): what is here stays, and it says how many are missing. "Try again" is there. Set `error` back to `false` when you begin anew.
- **Everything is here:** only your rows. Soft, Sheet and Two-tone have "Load again" at the top.

Both buttons call `onReload`.

## Props

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `title` | `string` | required | The heading of the card. A row of figures has none, there it is the name for a screen reader. |
| `loading` | `boolean` | required | True as long as something is still to come. |
| `onReload` | `() => void` | required | Runs at "Try again" and "Load again". |
| `error` | `boolean` | `false` | True when it broke off. |
| `usual` | `number` | `2000` | How long it usually takes, in milliseconds. |
| `unit` | `{ one, other }` | row, rows | What is loaded. A language with more forms adds them, such as `few`. |
| `locale` | `string` | `en-US` | How numbers, money and dates are written, and which form of `unit` fits. |
| `currency` | `string` | `USD` | For money. |
| `labels` | `Partial<LoadingLabels>` | English | The words it writes itself, see below. |

For a table:

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `columns` | `Column[]` | required | See below. |
| `rows` | `Row[]` | required | The rows that are here. |
| `rowKey` | `string` | required | The column that is different in every row. |
| `total` | `number` | none | How many rows there will be, as soon as you know it. |
| `room` | `number` | `6` | How many rows the card keeps room for as long as nobody knows. |
| `note` | `string` | the number of rows | Words at the top right when everything is here, such as "6 of 142". |
| `selected`, `defaultSelected`, `onSelect` | `string`, `string`, `(key) => void` | none | The picked row in Soft, Sheet and Two-tone. It works by itself with `defaultSelected`, or steered by you with `selected`. |

For a row of figures there is only `figures`, each `{ label, value?, format?, digits?, note?, bars? }`. `format` is `number`, `money` or `percent`, where 2.1 means 2.1%.

A column:

| Field | Type | Default | What it does |
| --- | --- | --- | --- |
| `key`, `title` | `string` | required | The field in your row, and the heading. |
| `type` | `text`, `number`, `money`, `date`, `status` | `text` | How the values are printed. A date is written as `2026-12-22`. |
| `width`, `narrowWidth` | `number` | `1`, `width` | Its share beside the other columns, in a wide and in a narrow card. |
| `wide` | `boolean` | `false` | Leaves the column out in a narrow card. |
| `states` | `{ name, tone?, icon? }[]` | none | For a status column in Soft, Sheet and Two-tone: the colour (`open`, `now`, `done`, `bad`) and the icon of each word. |
| `bars` | `number[]` | goes with the type | How long the bars are that stand in for the words, in px, row by row. |
| `render` | `(row) => ReactNode` | none | Your own content for the cell. |

## Words

`labels` replaces any of these. `{here}`, `{left}` and `{total}` are numbers, `{things}` is the unit that goes with them.

```ts
{ all: '{total} {things}', noneYet: 'None here yet', none: 'None here', counted: '{here} of {total} here', uncounted: '{here} here so far', onlyHere: '{here} here',
  loading: 'Loading {things}', loadingMore: 'Loading more {things}', loadingLeft: 'Loading {left} more', loadingLast: 'Loading the last one',
  slow: 'Slower than usual', slowLeft: 'Slower than usual, {left} to come',
  failed: 'The {things} did not load', failedRest: 'The rest did not load', failedLeft: '{left} {things} did not load',
  tryAgain: 'Try again', loadAgain: 'Load again',
  figureLoading: 'Loading', figureFailed: 'Did not load', figureMissing: 'Not here',
  heardRest: 'Loading the rest', heardSlow: 'Loading is slower than usual', heardFailed: '{left} of {total} {things} did not load', heardAll: '{total} {things} loaded' }
```

Headline has its own large words, `headline` to `headlineFiguresFailed`. They stand in `shared.ts` with all the others.

## Keys and screen readers

The buttons work with Enter and Space. When "Try again" goes away because it loads again, the cursor goes to the table, and back to the button if that comes back. In Soft, Sheet and Two-tone a row is picked with a click, or with Enter or Space on its first cell.

A screen reader hears when it begins to load, when it gets slow, when it breaks off and when everything is here. It is not told about every row, and not at all about a quick load. The rows that are here are a real table, and the bars are hidden from it.

There is one calm movement, slowly there and back, and none when it broke off. Somebody who asked for less movement gets none at all.

## What it cannot do

- It does not load. Your page does, and says how far it is.
- It is for the first load, not for refreshing a table that is already full.
- No rows at all is not loading any more. That is the job of an empty screen, so show one in its place.
- The figures fill from the left. One that comes too early waits for those before it.
- A name longer than two lines ends with dots. A column does not grow with its content, so give it a larger `width`.
- A long number gets smaller, down to 12 px, and then breaks after a thousands sign.
- What `render` gives back has to fit into the row: 44 px high in the seven drawn ones, 50 to 54 px in the three others.
- A column needs 108 px (Soft, Sheet and Two-tone 118 px, in a narrow card 128 px), a figure 144 px. With less room the card scrolls sideways.
- It needs a browser from the second half of 2024. The waves swell where the browser can move the shape of a path in CSS (`d`). Elsewhere they go from one shape to the next at once.
- No text from right to left.
