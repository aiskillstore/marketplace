# Stat card

In this project: Soft, Sheet, Two-tone and Drums. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/stat

Four designs for the figures at the top of a dashboard. All take the same props, so you change the design by changing one import.

- `StatDrums`: coins for an area, parcels for bars, a road for a line, and a glass that is full at the target.
- `StatSoft`: a round icon, one large figure, and its chart in a soft block.
- `StatSheet`: all figures on one sheet, and the first one comes forward.
- `StatTwoTone`: the name in a block of colour, the figure and its chart below it.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { StatSoft } from './stat/soft';

<StatSoft
  dates={['2026-12-17', '2026-12-18', '2026-12-19']}
  items={[
    { label: 'Revenue', value: 18420.5, format: 'money', change: 6.2, history: [16118.3, 17345.1, 18420.5], chart: 'area' },
    { label: 'Orders', value: 142, change: 8.4, history: [126, 131, 142], href: '/orders' },
    { label: 'Return rate', value: 2.1, format: 'percent', target: 3, goodWhen: 'down' },
  ]}
/>;
```

Your own colour: set `--ui-brand` on `<html>`, or on any element that also has `data-theme`. Dark: `data-theme="dark"`.

What each design needs beside `theme.css`:

| Design | Files |
| --- | --- |
| Drums | `drums.tsx`, `drums.css`, `charts.tsx`, `charts.css`, `shared.ts` |
| Soft | `soft.tsx`, `soft.css`, `everyday.tsx`, `shared.ts` |
| Sheet | `sheet.tsx`, `sheet.css`, `everyday.tsx`, `shared.ts` |
| Two-tone | `two-tone.tsx`, `two-tone.css`, `everyday.tsx`, `shared.ts` |

`icons.tsx` holds the icons of the demo. The files that begin with `demo` or `check` are not needed in your project.

## Props of the row

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `items` | `StatItem[]` | required | The figures, in order. Corner takes four, the others any number. |
| `dates` | `string[]` | none | One ISO date, such as `2026-12-19`, for every entry in `history`. The last date belongs to the last entry. |
| `dateFormat` | `Intl.DateTimeFormatOptions` | short weekday | How a date is written, for example `{ month: 'short' }`. |
| `locale` | `string` | `en-US` | The language and habits for numbers and dates. |
| `currency` | `string` | `USD` | The currency of every figure with `format: 'money'`. |
| `label` | `string` | `Key figures` | The name of the row for a screen reader. |
| `labels` | `Partial<StatLabels>` | English | The words that the cards write themselves, see below. |
| `defaultSelected` | `number` | `0` | Spines and Index: the figure that lies open at first, counted from 0. |
| `selected` | `number` | none | Spines and Index: the figure that lies open, when you want to steer it yourself. |
| `onSelect` | `(index: number) => void` | none | Spines and Index: somebody opened another figure. |

## Props of one figure

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `label` | `string` | required | The name, such as "Revenue". |
| `value` | `number \| null` | required | The figure. `null` when there is none yet. |
| `format` | `'number' \| 'money' \| 'percent'` | `number` | With `percent`, 2.1 is written as 2.1%. |
| `digits` | `number` | by format | Digits after the point. |
| `change` | `number` | none | The change in percent: 6.2 is written as "Up 6.2%". |
| `changeText` | `string` | made for you | Your own line under the figure. |
| `goodWhen` | `'up' \| 'down'` | `up` | Which way is good news. Use `down` for costs, returns and churn. |
| `target` | `number` | none | The goal: at least this much, or at most this much when `goodWhen` is `down`. It is drawn in place of the history. A goal for the whole day counts as missed until it is reached, so during the day give what should be reached by now. For a goal of zero leave it out and give the history. |
| `history` | `(number \| null)[]` | none | The figures up to now, oldest first. `null` where one is missing. |
| `layers` | `{ label, history }[]` | none | The parts that add up to the figure, the largest first. They replace `history`, and Corner, Horizon and Index draw each one. |
| `chart` | `'bars' \| 'area' \| 'line'` | `bars`, `area` with `layers` | Bars and areas count from zero. A line suits averages and rates. |
| `icon` | `ReactNode` | none | Any icon that takes its colour from `currentColor`. |
| `href` | `string` | none | Makes the whole card a link. |
| `emptyText` | `string` | `Nothing yet` | Words in place of the figure when `value` is `null`. |
| `error` | `string` | none | Words in place of the figure when it could not be loaded. `changeText` can say what to do. |

## Words

`labels` replaces any of these. The words in braces are filled in for you.

```ts
{ up: 'Up {change}', down: 'Down {change}', same: 'No change',
  atMost: 'Target at most {target}', atLeast: 'Target at least {target}',
  over: 'Over the {target} target', under: 'Under the {target} target', target: 'Target {target}',
  product: '{second} × {third} = {product}',
  rounded: '{product}. {name} is rounded, so this differs from {total} by {difference}',
  empty: 'Nothing yet', attention: 'Needs a look' }
```

## Good to know

- Corner is one block of exactly four figures. With more it shows the first four. With any other number than four it writes a warning in the console while you develop. All other designs take any number.
- In Corner, Horizon and Index you can point at a layer to read its name, date and amount. With the keyboard: Tab to the card, then the arrow keys, and Escape to put the note away.
- In Spines and Index a closed figure is a button that opens it. Only the open one follows its `href`.
- Fuse reads the first three figures. It joins them only when the second times the third is the first, as with orders, average order value and revenue. A sentence for screen readers, which the mouse shows too, says the sum and how far rounding moves it.
- The designs with a drawing can start in a hidden tab. They draw at a usual size and measure themselves when the tab opens.
- In these designs a name has one line. Up to 18 letters fit at every width; a longer one may end in dots, with the whole name when the mouse rests on it. Spines and the three everyday designs go on to a second line.
- They show only the upper part of the scale of a `line`, so that a change of 2% can be seen. Soft, Sheet and Two-tone show it from zero, where the same change is almost flat.
- Colour never says something alone. A figure that needs a look has an arrow or sign, and words.
- `StatSoft`, `StatSheet` and `StatTwoTone` have no state and work as server components. The others are client components and are drawn on the server too.

## What it cannot do

- No loading state and no "Try again" button. Show your own placeholder until the figures are there.
- Links are plain `<a>` elements. With a router they load the whole page, unless your router catches links by itself.
- The charts are small. About 30 entries in `history` stay readable. For a whole year, give 12 months, not 365 days.
- Amounts in `layers` cannot be below zero. A `history` that goes below zero is always drawn as a line.
- There are five colours for layers. A sixth layer takes the first colour again.
- In Corner, keep `changeText` under about 26 letters. A longer line can reach into the chart.
- The outline of the open figure in Index and the necks of Fuse keep their round corners, whatever `--ui-radius` says.
- The first card of Sheet reaches 8 px over the edge of the sheet, so leave that much room around it.
- It needs a browser with `light-dark()`, relative colours and container queries: Chrome 123, Safari 17.5, Firefox 128 or newer.
