# Won and lost

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/bar-up-down

Which months made money, which ones lost it, and how much? Profit per month, rooms against last week, new subscriptions less cancelled ones. Three designs with the same props, so you swap one for another by changing the import.

## Use it

```tsx
import '../theme.css';
import { BarUpDownSoft } from './soft';

<BarUpDownSoft
  title="Profit per month"
  format="money" currency="USD" locale="en-US"
  now="2026-12-28"
  series={{ name: 'Profit', points: [{ x: '2026-10', y: -4700 }, { x: '2026-11', y: 38900 }, { x: '2026-12', y: 73100 }] }}
/>
```

The chart is as wide as the box you put it in, from 340 px up. Set `--ui-brand` on the same element as `data-theme`, or on `:root`, and every colour follows.

## The designs and their files

Every design needs `shared.tsx`, `shared.css`, `data.ts` and `drawing.ts`, and these:

| Design | Import | Files | Shows |
| --- | --- | --- | --- |
| Soft | `BarUpDownSoft` | `soft.tsx`, `soft.css`, `everyday.tsx`, `everyday.css` | a round button with an arrow on zero, and the bar grows out of it |
| Sheet | `BarUpDownSheet` | `sheet.tsx`, `sheet.css`, `everyday.tsx`, `everyday.css` | one row for each month with its amount, and the month you are on stands in front |
| Two-tone | `BarUpDownTwoTone` | `two-tone.tsx`, `two-tone.css`, `everyday.tsx`, `everyday.css` | the names stand on zero, with the sum of all that was won and all that was lost |

## Props

| Prop | What it is | Without it |
| --- | --- | --- |
| `title` | The heading, also the name of the chart for screen readers. | required |
| `series` | `{ name, points: [{ x, y }] }`, or a list of them that are added up for each month. `x` is an ISO date or time (`'2026-12'`, `'2026-12-19'`, `'2026-12-19T14:00'`) or a plain name such as `'Berlin'`. `y` is a number, below zero for a loss, or `null` if there is none. | required |
| `now` | The month you are on: a date inside it, or its name. It is chosen at first, and the words add "this month" or "today". | the last month with a number |
| `format` | `'money'`, `'number'` or `'percent'`. Percent takes 8.5 for 8.5%. | `'number'` |
| `currency` | Three letters, such as `'EUR'`. Only for money. | `'USD'` |
| `locale` | How numbers and dates are written, such as `'de-DE'`. | `'en-US'` |
| `timeZone` | The zone for times that end in `Z` or an offset. Other times are shown as you write them. | `'UTC'` |
| `height` | Pixels of the drawing under the words. Orbit never gets smaller than half its size, and a row in Spine and Sheet never lower than its words need. | what the design looks best at |
| `labels` | Your own words, any of: `won` and `lost` (Two-tone), `noData`, `empty`. | English |

Hours, days, weeks, months and years need no setting: the distance between the points decides how a date is written.

One month is always chosen, and the words above say its date and its whole amount. In Depth, Orbit and Spine a press chooses another one, and Escape leads back to the first choice. In Soft, Sheet and Two-tone pointing is enough. The arrow keys walk through the months, Home and End go to the first and the last one. All months together take one press of Tab. Screen readers hear the date and the amount of every month.

In Depth, Orbit and Spine the blue is deeper the larger the win is, measured against the best one. Depth, Orbit and Spine move for 420 ms when you choose another month, and not at all for a reader who asked for less movement.

## What it cannot do

- Several series beside each other. They are added up.
- Something of your own on a click.
- Very many entries. Up to 12 look good at 340 px and up to 31 still work. Then Spine and Sheet get high, a row for each of them.
- All names of dates side by side in a narrow box: then every second or third one shows, or Soft and Two-tone write the first letter. Names of things are cut short with dots, and the whole name stands above when you choose them.
- Loading or error states.
- Text from right to left inside the drawing: time always runs from left to right.
- Old browsers. It needs `light-dark()`, container queries and relative colours. Tested on Linux in Chrome. Not tested in Firefox and Safari.
