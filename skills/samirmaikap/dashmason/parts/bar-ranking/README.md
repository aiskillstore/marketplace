# Best sellers

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/bar-ranking

A ranking: products by revenue, room types by nights, plans by subscribers. Three designs with the same props, so you swap one for another by changing the import.

## Use it

```tsx
import '../theme.css';
import { BarRankingSoft } from './soft';

<BarRankingSoft
  title="Best sellers this month"
  format="money" currency="USD" locale="en-US"
  series={{ name: 'Revenue', points: [{ x: 'Linen bed set', y: 42860 }, { x: 'Wool throw', y: 27940 }] }}
/>
```

The card is as wide as the box you put it in, from 340 px up. Set `--ui-brand` on the same element as `data-theme`, or on `:root`, and every colour follows. Dark: `data-theme="dark"`.

## The designs and their files

Every design needs `shared.tsx`, `shared.css`, `data.ts`, and these:

| Design | Import | Files | Good for |
| --- | --- | --- | --- |
| Soft | `BarRankingSoft` | `soft.tsx`, `soft.css`, `everyday.tsx`, `everyday.css` | Every day. Bars in soft tracks. |
| Sheet | `BarRankingSheet` | `sheet.tsx`, `sheet.css`, `everyday.tsx`, `everyday.css` | Every day. Long names, because each has a line of its own. |
| Two-tone | `BarRankingTwoTone` | `two-tone.tsx`, `two-tone.css`, `everyday.tsx`, `everyday.css` | Every day. Names on one side, bars on the other. |

## Props

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `title` | `string` | required | The heading. A screen reader reads it as the name of the card too. |
| `series` | `{ name, points: { x: string, y: number \| null }[] }` | required | What is ranked, in any order. The card sorts it. `null` means there is no number, and stands at the end. |
| `format` | `'number' \| 'money' \| 'percent'` | `'number'` | `'percent'` takes 82 for 82%. |
| `currency` | `string` | `'USD'` | Three letters, for `'money'`. |
| `locale` | `string` | `'en-US'` | How numbers are written. |
| `limit` | `number` | `7` | How many stand there before the button for the rest. Lineup shows all and moves sideways instead. |
| `labels` | `Partial<RankingLabels>` | English | The words the card writes itself, see below. |

| Label | Default |
| --- | --- |
| `share`, `tiny` | `'{share} of the first'`, and `'under {share}'` for less than one percent |
| `best` | `'The best one'`, in Soft, Sheet and Two-tone |
| `more`, `less` | `'{count} more'`, `'Show fewer'` |
| `back`, `on` | `'The ones before'`, `'The ones after'`, for the two arrows in Lineup |
| `noData` | `'No data'` |
| `empty`, `hint` | `'Nothing sold yet'`, `'Your best sellers stand here after the first sale.'` |
| `spoken` | `'Number {place}: {name}, {amount}'`, what a screen reader reads |

## Good to know

- Every bar is as long as its number, from zero up. The first one is the full length. A number below zero has no bar, its amount says so.
- Money has no cents where every amount is a whole number. As soon as one has cents, all have.
- One row is in front, at the start the first. A press or the arrow keys, Home and End bring another one there. All rows together take one press of Tab.
- With one more than `limit` all of them stand there. A button for one single row would take the room of that row.
- A name that is too long ends in dots, and pointing at it shows it whole. In Ground and Lineup the row in front shows more of it.
- In Two-tone an amount that has no room beside its bar goes under the name, and then all of them do.
- The words are measured in your font, so any font works, also one that loads late. The card is drawn on the server for a width of 480 px and drawn again for the real width before you see it move. It can also start hidden.
- Ground and Lineup glide for less than half a second when you press a row. Where the reader asked for less movement, everything is there at once.

## What it cannot do

- One series. For several beside each other take the Bar chart.
- It does not tell you which row was pressed, and it is no list of links.
- Ground needs a clear first one. When all are about as strong, take Sheet or Soft.
- Lineup is made for up to about ten. More of them move sideways, and you do not see them all at once.
- It needs a browser with `light-dark()`, relative colours and container queries: Chrome 123, Safari 17.5, Firefox 128 or newer.
