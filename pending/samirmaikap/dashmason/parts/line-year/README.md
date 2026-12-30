# A whole year

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/line-year

One number for each month, a whole year at a glance: revenue, rooms taken, profit. Three designs with the same props, so you swap one for another by changing the import.

## Use it

```tsx
import '../theme.css';
import { LineYearSoft } from './soft';

<LineYearSoft
  title="Revenue in 2026"
  format="money" currency="USD" locale="en-US"
  now="2026-12-19"
  series={{ name: '2026', points: [{ x: '2026-01', y: 268400 }, { x: '2026-02', y: 251900 }] }}
  compareWith={{ name: '2025', points: [{ x: '2025-01', y: 231800 }, { x: '2025-02', y: 226400 }] }}
/>
```

Copy the files of the design you want, and with every design `shared.tsx`, `shared.css`, `data.ts` and `drawing.ts`:

| Design | What it is | Its files |
| --- | --- | --- |
| `LineYearSoft` | The year and the one before as two lines. The four columns under them are the buttons. | `soft.*`, `everyday.*` |
| `LineYearSheet` | One sheet with four parts. The three months you choose come forward. | `sheet.*`, `everyday.*` |
| `LineYearTwoTone` | Each column is joined to its sum in a second colour. | `two-tone.*`, `everyday.*` |

`name.*` is a `.tsx` and a `.css`. The chart is as wide as the box you put it in, from 340 px up. Set `--ui-brand` on the same element as `data-theme`, or on `:root`, and every colour follows.

## Props

| Prop | What it is | Without it |
| --- | --- | --- |
| `title` | The heading, also the name of the chart for screen readers. | required |
| `series` | The year: `{ name, points }`. A point is `{ x, y }`, where `x` is a month or any day in it, such as `'2026-03'` or `'2026-03-31'`, and `y` a number, or `null` for no number. Of two points in one month the last one counts. | required |
| `compareWith` | A second line, such as the year before or a plan. It is laid under the first month by month, whole years apart. | no comparison |
| `now` | Today. Its month is not over, so it is paler and not judged. Later months are left out. | all months are over |
| `format` | `'money'`, `'number'` or `'percent'`. For percent, 82 means 82%. | `'number'` |
| `currency` | Three letters, such as `'EUR'`. Only for money. | `'USD'` |
| `locale` | How numbers and months are written, such as `'de-DE'`. | `'en-US'` |
| `timeZone` | For days with a time that ends in `Z` or an offset: the zone that decides their month. | `'UTC'` |
| `selected` | The month that stays chosen, such as `'2026-10'`. Then you decide, and `onSelect` tells you what was pressed. | the chart keeps it by itself |
| `defaultSelected` | The month that is chosen at the beginning. | Carousel: the best month. All others: the last three with a number |
| `onSelect` | Something was chosen. Gets the month, or the first of the three: `'2026-10'`. | |
| `labels` | Your own words, such as `{ last: '{amount} im letzten Jahr' }`. All of them stand in `defaultLabels` in `data.ts`. | English |

The year begins with the first month you give. For a year that began later, give January with `y: null`. Of more than twelve months the last twelve are drawn, so it also works for "the last twelve months" or a year from April to March.

In Carousel you choose a month. In all others you choose three months at a time, and see their sum. For percent it is their average. In Soft, Sheet and Two-tone you also point at a month. Tab goes to the chart, the arrow keys, Home and End go on from there. Screen readers hear every month with its number and the year before, and find all numbers in a table.

Soft, Sheet and Two-tone say how far the year is ahead of the other one. The sum of the other year only counts months that this year has too. From zero or from below zero there is no percentage, so the chart writes the amount. From eleven times as much on it writes `15 times`. Between two percentages it writes points.

For a plan instead of last year, change three labels: `last`, `more` and `less`.

## What it cannot do

- More or less than twelve places. There are no weeks and no days.
- Carousel compares roughly: the back of the ring stands higher in the picture than the front, and only the height of the wall is the number. A month at zero or below has no wall. Its amount is written when you choose it.
- Carousel and Rooms write the year before as a number. They do not draw it.
- In Rooms the open room is wider than the others, so the line is steeper in the closed ones. Its heights stay true.
- In a narrow card a long amount is written short, such as `$805k`, and if that is too long without its currency.
- A gap in a line. It runs on from the month before to the month after. In Carousel the ring is open there.
- Choosing months without a number, a scale you set yourself, links, loading or error states.
- Old browsers. It needs `light-dark()`, `color-mix()`, colours made from others (`oklch(from …)`) and container queries. Tested in Chrome on Linux. Not tested in Safari and Firefox.
