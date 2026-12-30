# Bar chart

In this project: Soft, Sheet, Two-tone and Drums. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/bar-chart

Revenue per day, rooms per night, subscriptions per month. Four designs with the same props, so you swap one for another by changing the import.

## Use it

```tsx
import '../theme.css';
import { BarSoft } from './soft';

<BarSoft
  title="Revenue per day"
  format="money" currency="USD" locale="en-US"
  now="2026-12-19"
  series={{ name: 'Revenue', points: [{ x: '2026-12-18', y: 17345.1 }, { x: '2026-12-19', y: 18420.5 }] }}
/>
```

The chart is as wide as the box you put it in, from 340 px up. Set `--ui-brand` on the same element as `data-theme`, or on `:root`, and every colour follows.

## The designs and their files

Every design needs `shared.tsx`, `shared.css`, `data.ts` and `drawing.ts`, and these:

| Design | Import | Files | Shows |
| --- | --- | --- | --- |
| Soft | `BarSoft` | `soft.tsx`, `soft.css`, `everyday.tsx`, `everyday.css` | the sum |
| Sheet | `BarSheet` | `sheet.tsx`, `sheet.css`, `everyday.tsx`, `everyday.css` | the sum |
| Two-tone | `BarTwoTone` | `two-tone.tsx`, `two-tone.css`, `everyday.tsx`, `everyday.css` | the first series, and the others together |
| Drums | `BarDrums` | `drums.tsx`, `drums.css`, `round.tsx`, `round.css` | up to five series |

## Props

| Prop | What it is | Without it |
| --- | --- | --- |
| `title` | The heading, also the name of the chart for screen readers. | required |
| `series` | `{ name, points: [{ x, y }] }`, or a list of them that lie on each other in one bar. `x` is an ISO date or time (`'2026-12'`, `'2026-12-19'`, `'2026-12-19T14:00'`) or a plain name such as `'Chair'`. `y` is a number, or `null` if there is none. | required |
| `now` | The bar you are on, which is lit: a date inside it, or its name. With a date the card adds "today" or "this month". | the last bar with a number |
| `format` | `'money'`, `'number'` or `'percent'`. Percent takes 82 for 82%, and the card shows the average instead of the sum. | `'number'` |
| `currency` | Three letters, such as `'EUR'`. Only for money. | `'USD'` |
| `locale` | How numbers and dates are written, such as `'de-DE'`. | `'en-US'` |
| `timeZone` | The zone for times that end in `Z` or an offset. Other times are shown as you write them. | `'UTC'` |
| `height` | Pixels of the drawing with its names. | what the design looks best at: 218 to 346, and up to 520 for the last five, which grow with the width |
| `labels` | Your own words, any of: `total`, `range` (`'{from} to {to}'`), `noData`, `empty`, `other`, `fullQuarter` (Rainbow, `'A full quarter is {name}'`), `dot` (Seeds, `'1 dot is {amount}'`). | English |

Hours, days, weeks, months and years need no setting: the distance between the bars decides how a date is written.

Pointing at a bar, tapping it or walking with the arrow keys shows its amount and its date above. Home and End go to the first and the last bar. All bars together take one press of Tab. Screen readers hear the date, the amount and the amount of every series.

Fan, Spool, Carousel, Arena and Sweep answer to a press instead, not to pointing: a plate that turns would spin under a passing mouse. They show the bar you are on, not all bars together. A pressed bar stays until you press another one, and a press on the bar you are on goes back to it. The bodies take 0.4 seconds to move, or none if the visitor asked for less motion.

## What it cannot do

- Bars below zero. They are drawn without height, but the card says the real amount.
- A scale that does not begin at zero, an axis, or lines to read amounts from.
- A second period to compare with (that is what Two weeks is for), a target, or a click that does something of your own.
- Very many bars. Up to 12 look good at 340 px and up to 31 still work. Core leaves out the names of thin layers. The words above always have them.
- In Spool blocks thinner than 18 px have no words, and in Carousel a column can stand in front of the name of another one. With a month on the plate it can also hide the bar itself, until a press on a neighbour turns the plate. The chosen bar always says its name.
- All names of dates side by side in a narrow box: then every second or third one shows. Names of things are cut short with dots, and the whole name stands above when you point at the bar.
- Quarters as dates. Write them as names: `'Q1'`.
- More series than the design has colours for. The last ones are taken together as `labels.other`.
- Loading or error states.
- Text from right to left inside the drawing: time always runs from left to right.
- Old browsers. It needs `light-dark()`, container queries and relative colours. Tested on Linux in Chrome, and the first eleven designs also in Firefox and in WebKit, the engine of Safari. Not tested in Safari itself.
