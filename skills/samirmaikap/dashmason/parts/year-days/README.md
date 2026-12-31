# Every day of the year

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/year-days

365 days at once: orders, revenue, rooms taken, sign-ups. Three designs with the same props, so you swap one for another by changing the import.

## Use it

```tsx
import '../theme.css';
import { YearDaysSoft } from './soft';

<YearDaysSoft
  title="Orders per day in 2026"
  now="2026-12-19"
  series={{ name: 'orders', one: 'order', points: [{ x: '2026-12-18', y: 131 }, { x: '2026-12-19', y: 142 }] }}
/>
```

Give it one point for each day. A closed day is 0, a day without a number is `null` or left out. The chart is as wide as the box you put it in, from 340 px up. Set `--ui-brand` on the same element as `data-theme`, or on `:root`, and every colour follows.

## The designs and their files

Every design needs `shared.tsx`, `shared.css`, `data.ts` and `drawing.ts`, and these:

| Design | Import | Files | What a day is |
| --- | --- | --- | --- |
| Soft | `YearDaysSoft` | `soft.tsx`, `soft.css`, `everyday.tsx`, `everyday.css` | a square in one of four blues, on soft blocks |
| Sheet | `YearDaysSheet` | `sheet.tsx`, `sheet.css`, `everyday.tsx`, `everyday.css` | the same on one sheet, the chosen month comes forward |
| Two-tone | `YearDaysTwoTone` | `two-tone.tsx`, `two-tone.css`, `everyday.tsx`, `everyday.css` | the same under a coloured name for each month |

## Props

| Prop | What it is | Without it |
| --- | --- | --- |
| `title` | The heading, also the name of the chart for screen readers. | required |
| `series` | `{ name, one, points: [{ x, y }] }`. `x` is a day as an ISO date (`'2026-12-19'`), `y` is a number, or `null` if there is none. The points can come in any order. `name` is what you count, such as `'orders'`, and stands behind every amount. `one` is the word for exactly one. | required, `one` is not |
| `now` | The day it is. Later days are left out. | the last day you give |
| `format` | `'money'`, `'number'` or `'percent'`. Percent takes 82 for 82%, and months and the year show their average instead of their sum. | `'number'` |
| `currency` | Three letters, such as `'EUR'`. Only for money. | `'USD'` |
| `locale` | How numbers and dates are written, such as `'de-DE'`. | `'en-US'` |
| `timeZone` | Only for points with a time and a zone: the zone that decides which day they are in. | `'UTC'` |
| `weekStart` | The first day of a week in Soft, Sheet and Two-tone: 0 is Sunday, 1 is Monday. | `0` |
| `selected` | The chosen day, if you keep it yourself. Then it only changes when you change it. | the chart keeps it |
| `defaultSelected` | The day that is chosen first. | the best day |
| `onSelect` | Is told the day that was chosen, as `'2026-11-27'`. | |
| `labels` | Your own words, any of those in `defaultLabels` in `data.ts`. | English |

A press chooses a day. In Soft, Sheet and Two-tone pointing at a day already shows it. The whole chart takes one press of Tab. The arrow keys go a day or a week, Home and End to the first and the last day, Escape back to the best one. Page Up and Page Down go a month in Soft, Sheet and Two-tone. Screen readers hear the day and its amount, and find the sum and the best day of each month in a table.

Cobble works out its stones once for a set of numbers and a width, not on every press. That takes a tenth of a second or less, and up to a third for a year that has nearly everything in a few months. There is no chance in it, so the server and the browser draw the same.

## What it cannot do

- More than twelve months. Of more days the last twelve months are shown.
- Two series, a year to compare with, a target, or a click that opens something of yours. `onSelect` tells you the day.
- Days below zero. They are drawn like a closed day, but the words say the real amount.
- One very strong day. It makes all others tiny in Pearls and Cogs. That is true to the numbers. Cobble stands it better, and the squares of Soft, Sheet and Two-tone do not mind at all.
- Percentages in Cobble. They work, but parts of a plate look like parts of a whole, and these are not. Take another design.
- An exact comparison of two days that are nearly the same. The headline says the amounts.
- A number on every stone of Cobble in a narrow box. Very small stones have none. A press shows the day.
- Loading or error states.
- Text from right to left inside the drawing: time always runs from left to right.
- Old browsers. It needs `light-dark()`, container queries, `:has()` and relative colours. Tested on Linux in Chrome only. Not tested in Safari or Firefox.
