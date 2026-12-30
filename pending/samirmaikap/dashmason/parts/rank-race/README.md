# Who passed whom

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/rank-race

Best sellers month by month, rooms by nights sold, plans by revenue: who was first, who passed whom, and who fell behind. Three designs with the same props, so you swap one for another by changing the import.

## Use it

```tsx
import '../theme.css';
import { RankRaceSoft } from './soft';

<RankRaceSoft
  title="Best sellers, July to December"
  format="money" currency="USD" locale="en-US"
  series={[
    { name: 'Linen bed set', points: [{ x: '2026-11', y: 36800 }, { x: '2026-12', y: 42860 }] },
    { name: 'Stoneware mug, oat', points: [{ x: '2026-11', y: 39400 }, { x: '2026-12', y: 38112 }] },
  ]}
/>
```

You give the amounts, the chart counts the places. It is as wide as the box you put it in, from 340 px up. Set `--ui-brand` on the same element as `data-theme`, or on `:root`, and every colour follows.

## The designs and their files

Every design needs `shared.tsx`, `shared.css` and `data.ts`, and these:

| Design | Import | Files | Beside the places it shows |
| --- | --- | --- | --- |
| Soft | `RankRaceSoft` | `soft.tsx`, `soft.css`, `everyday.tsx`, `everyday.css` | the last amount of each, from 560 px on |
| Sheet | `RankRaceSheet` | `sheet.tsx`, `sheet.css`, `everyday.tsx`, `everyday.css` | the same |
| Two-tone | `RankRaceTwoTone` | `two-tone.tsx`, `two-tone.css`, `everyday.tsx`, `everyday.css` | the same |

## Props

| Prop | What it is | Without it |
| --- | --- | --- |
| `title` | The heading, also the name of the chart for screen readers. | required |
| `series` | A list of `{ name, points: [{ x, y }] }`. Every name is different. `x` is an ISO date or time: `'2026'`, `'2026-12'`, `'2026-12-19'` or `'2026-12-19T14:00'`. `y` is a number, or `null` if there is none: then there is no place either. | required |
| `now` | Points after this time are left out, such as a month that is not over. | all points |
| `format` | `'money'`, `'number'` or `'percent'`. Percent takes 82 for 82%. | `'number'` |
| `currency` | Three letters, such as `'EUR'`. Only for money. | `'USD'` |
| `locale` | How numbers and dates are written, such as `'de-DE'`. | `'en-US'` |
| `timeZone` | The zone for times that end in `Z` or an offset. Other times are shown as you write them. | `'UTC'` |
| `selected`, `onSelect` | The name of the chosen one, if your page keeps it. `onSelect` gets the name that was pressed. | the chart keeps it by itself |
| `defaultSelected` | Who is chosen first. | the best one of the last time |
| `time`, `onTimeChange` | The chosen time, if your page keeps it. `onTimeChange` gets the `x` as you wrote it. | the chart keeps it by itself |
| `defaultTime` | The time that is chosen first. | the last one |
| `labels` | Your own words. Any of them: | English |

Years, months, days and hours need no setting: the times themselves decide how they are written.

The words in `labels`, with what is put into them:

| Label | English |
| --- | --- |
| `from`, `stay`, `once` | `From {first} to {last}`, `{place} all the way`, `Place {place}` |
| `amount`, `noAmount` | `{name}, {amount} {time}`, `{name}, no number {time}` |
| `inTime`, `onTime`, `atTime` | `in {time}` for months and years, `on {time}` for days, `at {time}` for hours |
| `passed`, `behind`, `both` | `Passed {names}`, `Fell behind {names}`, `Passed {passed}, fell behind {behind}` |
| `still`, `start`, `fresh`, `out` | `Still in place {place}`, `Starts in place {place}`, `New, in place {place}`, `Not in the ranking` |
| `and`, `more` | `{names} and {last}`, `{count} more` |
| `empty`, `hint` | `Nothing sold yet`, `The first sales bring the first places.` |
| `noNumber` | `No number`, only in Soft, Sheet and Two-tone |
| `names`, `times`, `spoken`, `spokenOut` | for screen readers: `Product`, `Time`, `{name}, place {place}, {amount}`, `{name}, no number` |

## How it counts

- The largest amount has place 1. Two with the same amount get two places: the one that comes first in your list has the better one, in every design.
- A zero has a place, the last one. `null`, or a time that is missing, has none, and the line breaks there.
- "Passed" compares with the time just before. Whoever was not there then is new.

Pressing a name chooses it, and pressing a time shows how it stood then. In the drawing itself every ball, disc and place can be pressed too. The names and the times each take one press of Tab, and the arrow keys, Home and End go through them.

## What it cannot do

- Shared places: 1, 2, 2, 4 does not exist here.
- Places that you count yourself. Give amounts, or points that are higher for a better place.
- Amounts below zero have a place, but no height in Hoops and only a point in Beads. The words say the real amount.
- Many rows: 7 look best and 12 still work. In Hoops thin discs have no room for their name, and a press on one says it above. In Lock you only read the ones next to the chosen one.
- Many times in a narrow box: the drawing then moves sideways, and the chosen time can always be seen. A thin column in Hoops writes only the first letter of a month.
- Long names are broken into lines and then cut short with dots. The whole name stands above when it is chosen, and shows when you point at it.
- Quarters and weeks as such. Give the first day of the week, or the first month of the quarter.
- A second period to compare with, a target, or loading and error states.
- Text from right to left inside the drawing: time always runs from left to right.
- Old browsers. It needs `light-dark()`, container queries and relative colours. Tested in Chrome on Linux. Not tested in Firefox and Safari.
