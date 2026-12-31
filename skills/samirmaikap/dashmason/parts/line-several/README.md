# Several lines

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/line-several

How a few things run side by side over time: revenue by channel, nights by room, money won and lost by plan. Three designs with the same props, so you swap one for another by changing the import.

## Use it

```tsx
import '../theme.css';
import { LineSeveralSoft } from './soft';

<LineSeveralSoft
  title="Revenue by channel"
  format="money" currency="USD" locale="en-US"
  series={[
    { name: 'Online store', icon: <Bag />, points: [{ x: '2026-01-01', y: 107360 }, { x: '2026-02-01', y: 101905 }] },
    { name: 'Wholesale', icon: <Truck />, points: [{ x: '2026-01-01', y: 75152 }, { x: '2026-02-01', y: 69387 }] },
  ]}
/>
```

Copy the files of the design you want, and with every design `shared.tsx`, `shared.css`, `data.ts` and `drawing.ts`:

| Design | What it is | Its files |
| --- | --- | --- |
| `LineSeveralSoft` | All lines on one scale, each one ends in its icon. The one you choose is thick. | `soft.*`, `everyday.*` |
| `LineSeveralSheet` | The series you choose comes forward, and so does the time you point at. | `sheet.*`, `everyday.*` |
| `LineSeveralTwoTone` | Each series is a block in its own colour, joined to its amount. | `two-tone.*`, `everyday.*` |

`name.*` is a `.tsx` and a `.css`. Use any icon that takes its colour from `currentColor`.

The chart is as wide as the box you put it in, from 340 px up. Set `--ui-brand` on the same element as `data-theme`, or on `:root`, and every colour follows.

## Props

| Prop | What it is | Without it |
| --- | --- | --- |
| `title` | The heading, also the name of the chart for screen readers. | required |
| `series` | The lines: `{ name, points, icon? }`. A point is `{ x, y }`, where `x` is an ISO date or time and `y` a number, or `null` for no number. Every series needs a different `name`. Only Soft, Sheet and Two-tone show the icon. Without one they show the first letter. | required |
| `now` | Points after this time are left out, such as a month that is not over. | all points |
| `format` | `'money'`, `'number'` or `'percent'`. For percent, 82 means 82%. | `'number'` |
| `currency` | Three letters, such as `'EUR'`. Only for money. | `'USD'` |
| `locale` | How numbers and times are written, such as `'de-DE'`. | `'en-US'` |
| `timeZone` | For times that end in `Z` or an offset: the zone they are shown in. Other times are shown as you wrote them. | `'UTC'` |
| `selected` | The `name` of the series that stays chosen. Then you decide, and `onSelect` tells you what was pressed. | the chart keeps it by itself |
| `defaultSelected` | The series that is chosen at the beginning. | the one with the highest last number |
| `onSelect` | A series was chosen: its `name`. | |
| `labels` | Your own words, such as `{ more: '{amount} mehr als {first}' }`. All of them stand in `defaultLabels` in `data.ts`. | English |

The points can be hours, days, months or years apart. How their time is written follows from that.

A press on a line, a ball or a name chooses a series. In Soft, Sheet and Two-tone you also point at a time, and all amounts follow. Tab goes to the series and then to the times, the arrow keys, Home and End go on from there. Screen readers hear every series with its last number and how far it has come, and find all numbers in a table.

How far a series has come is counted from its first number. From zero or from below zero there is no percentage, so the chart writes the amount. From eleven times as much on it writes `15×`. Between two percentages it writes points.

## What it cannot do

- More than ten colours: the sixth to the tenth series wear the first five colours again, but paler. The eleventh begins again.
- More than seven series with their icons at the ends of the lines in Soft, Sheet and Two-tone. From the eighth on the icons stand only in the list.
- Marbles compares the last numbers. How the lines run compares only in shape, because every ball has a scale of its own.
- Marbles shows six numbers of each line, evenly spread from the first to the last. A peak between two of them is not to be seen.
- A last number near zero or below it. In Marbles its ball has the smallest size, a radius of 15 px.
- Marbles sorts by size. Soft, Sheet and Two-tone sort their list by the last number. Sleeve keeps your order in a narrow card.
- Sleeve writes as many numbers into the line as fit, and always the last one.
- A gap in a line. It runs on from the number before to the number after.
- Lines on two scales, a scale you set yourself, a range of time to zoom into, links, loading or error states.
- Two series with the same name.
- Old browsers. It needs `light-dark()`, `color-mix()`, colours made from others (`oklch(from …)`) and container queries. Tested in Chrome on Linux. Not tested in Safari and Firefox.
