# A line to reach

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/area-goal

How often a number gets to where you want it: revenue per day against a daily goal, rooms taken per night against 80%, tickets answered against what the team promised. Three designs with the same props, so you swap one for another by changing the import.

## Use it

```tsx
import '../theme.css';
import { GoalSoft } from './soft';

<GoalSoft
  title="Revenue per day"
  series={{ name: 'Revenue', points: [{ x: '2026-12-18', y: 17345.1 }, { x: '2026-12-19', y: 19120.4 }] }}
  goal={15000}
  format="money"
/>
```

You give the numbers and the goal, the design counts and compares. It is as wide as the box you put it in, from 340 px up. Set `--ui-brand` on the same element as `data-theme`, or on `:root`, and every colour follows.

## The designs and their files

Every design needs `shared.tsx`, `shared.css`, `data.ts` and `drawing.ts`, and these:

| Design | Import | Files | Shows |
| --- | --- | --- | --- |
| Soft | `GoalSoft` | `soft.tsx`, `soft.css`, `everyday.tsx`, `everyday.css` | every day from zero up, the goal as a line across |
| Sheet | `GoalSheet` | `sheet.tsx`, `sheet.css`, `everyday.tsx`, `everyday.css` | a bar for each day, up or down from the goal |
| Two-tone | `GoalTwoTone` | `two-tone.tsx`, `two-tone.css`, `everyday.tsx`, `everyday.css` | days over against days under, as two blocks |

## Props

| Prop | What it is | Without it |
| --- | --- | --- |
| `title` | The heading, also the name of the card for screen readers. | required |
| `series` | The numbers: `{ name, points: [{ x, y }] }`. `x` is an ISO date or time (`'2026-12-19'`, `'2026-12-19T14:00'`, `'2026-12'`) or a plain name such as `'Round 2'`. `y` is the number, or `null` if there is none. `name` is what a screen reader calls the drawing. | required |
| `goal` | The number to reach. A day exactly on it counts as over. | required |
| `now` | The day you are on. Later points are left out. If it has no number yet, Cluster shows it as "Today". | the last point that has a number |
| `format` | `'money'`, `'number'` or `'percent'`. For percent give 82, not 0.82. | `'number'` |
| `currency` | Three letters, such as `'EUR'`. Only for `'money'`. | `'USD'` |
| `locale` | How numbers and dates are written, such as `'de-DE'`. | `'en-US'` |
| `timeZone` | The zone for times that end in `Z` or an offset. Other times are shown as you write them. | `'UTC'` |
| `weekStart` | Cluster: the first day of a week, 0 for Sunday, 1 for Monday. | `0` |
| `height` | Pixels of the drawing. In Soft and Sheet that is the block with the days, without the months under it in Soft. | what the design looks best at |
| `labels` | Your own words. All of them, each with what it is for, stand in `defaultLabels` in `data.ts`. `{goal}`, `{group}`, `{count}`, `{amount}` and `{when}` are filled in for you. | English |

Hours, days, weeks, months and years need no setting: the distance between the points decides. Days and weeks are gathered by month, months by year, hours by day. Days you leave out are there without a number, and count as neither over nor under.

In Soft, Sheet and Two-tone you point at a day, tap it or walk there with the arrow keys, and the card says how much it was and how far from the goal. A press on a month brings it to the front. In Cluster you point at a day to read it and press to keep it, and the arrow keys move one day or one week. In Ledge a press on a month draws that month alone, and a second press brings all of them back. Screen readers hear every day or every month with its count.

Ledge glides from one month to the next in half a second. With reduced motion it does not.

## What it cannot do

- A goal that changes over time. There is one goal for all days.
- A goal you want to stay under, such as costs or waiting time. Over the line is always the bright side. The words can be changed with `labels`, the colours not.
- Tell your page which day or month is pressed. The card keeps that to itself.
- Cluster shows which days were good, not how good. It is made for days: hours, weeks and names get a cell, but no weekday beside it. If there are more weeks than fit it draws the last ones and says so under the drawing, while the count stays that of all days.
- Ledge evens out neighbours of nearly the same size, so its side is a line and not steps. The counts come from your numbers. One day ten times as large as the goal pushes the edge far to the left.
- Sheet gives each month at least 32 px. If there are more than fit it draws the last ones and says so.
- Amounts below zero are drawn as zero in Soft and Ledge. Sheet and Two-tone draw them. All write them.
- Quarters as dates. Write them as names: `'Q1'`.
- Loading or error states.
- Text from right to left inside the drawing: time always runs from left to right.
- Counts in every grammar. "10 days" comes from the browser in its basic form, so in some languages the words around it have to be chosen to fit.
- Old browsers. It needs `light-dark()`, container queries and relative colours. Tested in Chrome on Linux only.
