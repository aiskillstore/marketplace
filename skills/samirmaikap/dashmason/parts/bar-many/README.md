# Many days

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/bar-many

A whole season day by day: revenue, rooms sold, sign-ups. Three designs with the same props, so you swap one for another by changing the import.

## Use it

```tsx
import '../theme.css';
import { BarManySoft } from './soft';

<BarManySoft
  title="Revenue per day"
  format="money" currency="USD" locale="en-US"
  now="2026-12-19"
  series={{ name: 'Revenue', points: [{ x: '2026-12-18', y: 17345.1 }, { x: '2026-12-19', y: 18420.5 }] }}
/>
```

Give it one point for each day. Ninety days is what it is made for. The chart is as wide as the box you put it in, from 340 px up. Set `--ui-brand` on the same element as `data-theme`, or on `:root`, and every colour follows.

## The designs and their files

Every design needs `shared.tsx`, `shared.css`, `data.ts` and `drawing.ts`, and these:

| Design | Import | Files | You choose | The figure on top |
| --- | --- | --- | --- | --- |
| Soft | `BarManySoft` | `soft.tsx`, `soft.css`, `everyday.tsx`, `everyday.css` | a day | all days |
| Sheet | `BarManySheet` | `sheet.tsx`, `sheet.css`, `everyday.tsx`, `everyday.css` | a day | all days |
| Two-tone | `BarManyTwoTone` | `two-tone.tsx`, `two-tone.css`, `everyday.tsx`, `everyday.css` | a day, and its week opens below | all days |

## Props

| Prop | What it is | Without it |
| --- | --- | --- |
| `title` | The heading, also the name of the chart for screen readers. | required |
| `series` | `{ name, points: [{ x, y }] }`. `x` is a day as an ISO date (`'2026-12-19'`), `y` is a number, or `null` if there is none. The points can come in any order. A day you leave out keeps its place and has no number. | required |
| `now` | The day you begin with. Flare and Weeks begin with its week. | the last day with a number |
| `format` | `'money'`, `'number'` or `'percent'`. Percent takes 82 for 82%, and weeks and the figure on top show the average instead of the sum. | `'number'` |
| `currency` | Three letters, such as `'EUR'`. Only for money. | `'USD'` |
| `locale` | How numbers and dates are written, such as `'de-DE'`. | `'en-US'` |
| `weekStart` | The first day of a week: 0 is Sunday, 1 is Monday. | `0` |
| `height` | Pixels of the drawing with its names. | what the design looks best at: 140 to 425 |
| `labels` | Your own words, any of: `range` (`'{from} – {to}'`), `average`, `noData`, `empty`. | English |

In Flare, Swell and Weeks you press a day or a week. In Soft, Sheet and Two-tone pointing at a day shows it, and a press keeps it. The arrow keys go one step, Home and End to the first and the last. In the three everyday designs Page up and Page down go one week. The whole chart takes one press of Tab. Screen readers hear the day and its amount, or the week, its amount and the amount of each of its days.

## What it cannot do

- Several series, a second season to compare with, a target, or a click that does something of your own.
- Days below zero. They are drawn without height, but the words say the real amount.
- A scale that does not begin at zero, an axis, or lines to read amounts from.
- Hours, weeks or months as points. Every point is one day.
- Much more than ninety days in a narrow box. At 340 px a day of ninety is about 3 px wide. More days still work, but they get too thin to tell apart.
- Percentages in Weeks: seven shares on top of each other are not a share of anything. The figure above is the average and is right. Take another design.
- The name and amount of a very low day inside an open week in Weeks. There is no room for it. A screen reader hears it, and the other designs show it.
- Whole amounts in every narrow box. Flare and Two-tone write $18.4K where $18,421 has no room.
- Loading or error states.
- Text from right to left inside the drawing: time always runs from left to right.
- Old browsers. It needs `light-dark()`, container queries and relative colours. Tested on Linux in Chrome only. Not tested in Safari or Firefox.
