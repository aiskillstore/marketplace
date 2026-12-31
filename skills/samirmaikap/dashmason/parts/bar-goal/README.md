# Days and a goal

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/bar-goal

Which days reached the goal, and by how much? Revenue against a daily goal, rooms against a full house, subscriptions against a plan. Three designs with the same props, so you swap one for another by changing the import.

## Use it

```tsx
import '../theme.css';
import { BarGoalSoft } from './soft';

<BarGoalSoft
  title="Days on goal"
  goal={15000}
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
| Soft | `BarGoalSoft` | `soft.tsx`, `soft.css`, `everyday.tsx`, `everyday.css` | the goal is a pale track that a day fills |
| Sheet | `BarGoalSheet` | `sheet.tsx`, `sheet.css`, `everyday.tsx`, `everyday.css` | the goal is a line across all days, and the day you are on stands in front |
| Two-tone | `BarGoalTwoTone` | `two-tone.tsx`, `two-tone.css`, `everyday.tsx`, `everyday.css` | every bar is parted at the goal, with the sum of all that is over and all that is missing |

## Props

| Prop | What it is | Without it |
| --- | --- | --- |
| `title` | The heading, also the name of the chart for screen readers. | required |
| `series` | `{ name, points: [{ x, y }] }`, or a list of them that are added up for each day. `x` is an ISO date or time (`'2026-12'`, `'2026-12-19'`, `'2026-12-19T14:00'`) or a plain name such as `'Berlin'`. `y` is a number, or `null` if there is none. | required |
| `goal` | What every day has to reach. A day that is exactly on it has made it. | required |
| `now` | The day you are on: a date inside it, or its name. Soft and Two-tone write it bold, Sheet puts it in front, and the words add "today" or "this month". | the last day with a number |
| `format` | `'money'`, `'number'` or `'percent'`. Percent takes 82 for 82%. | `'number'` |
| `currency` | Three letters, such as `'EUR'`. Only for money. | `'USD'` |
| `locale` | How numbers and dates are written, such as `'de-DE'`. | `'en-US'` |
| `timeZone` | The zone for times that end in `Z` or an offset. Other times are shown as you write them. | `'UTC'` |
| `height` | Pixels of the drawing under the words. | what the design looks best at |
| `labels` | Your own words, any of: `goal`, `count` (`'{count} of {all}'`), `over` (`'{amount} over the goal'`), `short` (`'{amount} short of the goal'`), `exact`, `range` (`'{from} to {to}'`), `allOver` and `allShort` (Two-tone), `noData`, `empty`. | English |

Hours, days, weeks, months and years need no setting: the distance between the points decides how a date is written.

In Bloom, Reach and Wall a press opens a day, and a second press closes it. In Soft, Sheet and Two-tone pointing is enough. The words above then say the date, the whole amount and how far it is from the goal. The arrow keys walk through the days, Home and End go to the first and the last one, Escape closes the day. All days together take one press of Tab. Screen readers hear the date, the amount and the distance of every day.

Bloom, Reach and Wall move for 420 ms when a day opens, and not at all for a reader who asked for less movement.

## What it cannot do

- A different goal for every day.
- Days below zero. They are drawn as zero, but the words say the real amount.
- Something of your own on a click.
- Very many days. Up to 12 look good at 340 px and up to 31 still work. Then Bloom writes the dates around the flower, Reach leaves out the amounts in a narrow box, and Wall gets high: 26 px for every day.
- All names of dates side by side in a narrow box: then every second or third one shows. Names of things are cut short with dots, and the whole name stands above when you open them. In Bloom a petal that is too small stays without its name.
- Loading or error states.
- Text from right to left inside the drawing: time always runs from left to right.
- Old browsers. It needs `light-dark()`, container queries and relative colours. Tested on Linux in Chrome. Not tested in Firefox and Safari.
