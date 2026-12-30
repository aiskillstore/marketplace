# What is usual

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/bar-spread

How often each size comes up: orders by amount, nights by price, answers by waiting time. Three designs with the same props, so you swap one for another by changing the import.

## Use it

```tsx
import '../theme.css';
import { BarSpreadSoft } from './soft';

<BarSpreadSoft
  title="Orders by size, today"
  format="money" currency="USD" locale="en-US"
  series={{ name: 'orders', points: [{ x: 25, y: 6 }, { x: 50, y: 17 }, { x: 75, y: 28 }, { x: 100, y: 31 }, { x: null, y: 60 }] }}
/>
```

You sort your numbers into groups, and give one point for each group: `x` is where the group ends, `y` is how many lie in it. A group begins where the one before it ends. Give a group with nothing in it too, with `y: 0`. The chart is as wide as the box you put it in, from 340 px up. Set `--ui-brand` on the same element as `data-theme`, or on `:root`, and every colour follows.

## The designs and their files

Every design needs `shared.tsx`, `shared.css`, `data.ts` and `drawing.ts`, and these:

| Design | Import | Files | What shows how many |
| --- | --- | --- | --- |
| Soft | `BarSpreadSoft` | `soft.tsx`, `soft.css`, `everyday.tsx`, `everyday.css` | the height of a column |
| Sheet | `BarSpreadSheet` | `sheet.tsx`, `sheet.css`, `everyday.tsx`, `everyday.css` | the height of a column |
| Two-tone | `BarSpreadTwoTone` | `two-tone.tsx`, `two-tone.css`, `everyday.tsx`, `everyday.css` | the length of a bar |

## Props

| Prop | What it is | Without it |
| --- | --- | --- |
| `title` | The heading, also part of the name of the chart for screen readers. | required |
| `series` | `{ name, points: [{ x, y }] }`. `name` is what you count, such as `'orders'`. `x` is where a group ends, or `null` for a last group without an end. `y` is how many lie in it, or `null` if there is no number. The points can come in any order. | required |
| `now` | A size. You begin with the group it lies in. | the group that holds the most |
| `format` | How the sizes are written: `'money'`, `'number'` or `'percent'`. Percent takes 82 for 82%. | `'number'` |
| `currency` | Three letters, such as `'EUR'`. Only for money. | `'USD'` |
| `locale` | How numbers are written, such as `'de-DE'`. | `'en-US'` |
| `height` | Pixels of the drawing with its sizes. In Two-tone all rows share it, and none gets lower than 24 px. | what the design looks best at: 256 to 385, and 41 for each row in Two-tone |
| `labels` | Your own words, any of: `upTo` (`'Up to {to}'`), `between` (`'{from} to {to}'`), `over` (`'More than {from}'`), `only` (`'Any size'`), `share` (`'{count} of {all} {name}'`), `all` (`'{all} {name}'`), `noData`, `empty`. This is also the place for a unit: `'{from} to {to} min'`. | English |

You press a group to choose it, and its sizes and its count stand on top. The whole chart takes one press of Tab. The arrow keys go one group on or back, Home and End to the first and the last. Screen readers hear the sizes of a group, how many lie in it and how many there are in all.

## What it cannot do

- Sort your numbers into groups. You choose where the groups end.
- Two series, last month to compare with, or a click that does something of your own.
- Show how wide a group is. All groups get the same room, also when one goes from $25 to $50 and the next one from $100 to $300. Take steps of the same size where the shape matters.
- An average or a middle value. It marks the group that holds the most.
- Counts below zero. They are drawn without height and are not part of the sum, but the words say the real number.
- A scale that does not begin at zero, an axis, or lines to read counts from.
- Every count and every size in a narrow box. Where there is no room it writes 1.3M for 1,278,254, then leaves some out. The chosen group always says its sizes and its count on top.
- In Cocoon and Deck, a group with nothing in it leaves an empty place, or no place at all. The arrow keys still reach it, and a screen reader hears it.
- Many groups in Cocoon and Deck. Up to about twelve look good. Soft, Sheet and Swathe take about thirty, and Two-tone gets one row longer for each.
- Loading or error states.
- Text from right to left inside the drawing: small sizes are always on the left, and the bars of Two-tone always begin there.
- Old browsers. It needs `light-dark()`, container queries and relative colours. Tested on Linux in Chrome only. Not tested in Safari or Firefox.
