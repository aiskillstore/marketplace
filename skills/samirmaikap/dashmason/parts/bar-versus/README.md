# Two weeks

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/bar-versus

This week beside last week, this year beside the year before, day by day or thing by thing. Three designs with the same props, so you swap one for another by changing the import.

## Use it

```tsx
import '../theme.css';
import { BarVersusSoft } from './soft';

<BarVersusSoft
  title="Revenue this week"
  format="money" currency="USD" locale="en-US"
  series={{ name: 'This week', points: [{ x: '2026-12-18', y: 17345.1 }, { x: '2026-12-19', y: 18420.5 }] }}
  previous={{ name: 'Last week', points: [{ x: '2026-12-11', y: 15610.85 }, { x: '2026-12-12', y: 16842.2 }] }}
/>
```

The chart is as wide as the box you put it in, from 340 px up. Set `--ui-brand` on the same element as `data-theme`, or on `:root`, and every colour follows.

## The designs and their files

Every design needs `shared.tsx`, `shared.css`, `data.ts` and `drawing.ts`, and these:

| Design | Import | Files | What the size says |
| --- | --- | --- | --- |
| Soft | `BarVersusSoft` | `soft.tsx`, `soft.css`, `everyday.tsx`, `everyday.css` | height of a bar: the amount |
| Sheet | `BarVersusSheet` | `sheet.tsx`, `sheet.css`, `everyday.tsx`, `everyday.css` | height of a bar: the amount |
| Two-tone | `BarVersusTwoTone` | `two-tone.tsx`, `two-tone.css`, `everyday.tsx`, `everyday.css` | height of a bar: the amount |

## Props

| Prop | What it is | Without it |
| --- | --- | --- |
| `title` | The heading, also the name of the chart for screen readers. | required |
| `series` | This period: `{ name, points: [{ x, y }] }`. `x` is an ISO date or time (`'2026-12'`, `'2026-12-19'`, `'2026-12-19T14:00'`) or a plain name such as `'Chair'`. `y` is a number, or `null` if there is none yet. | required |
| `previous` | The period before, in the same form and with its own dates. Its first date is laid on the first date of `series`, and the others follow. Months are counted as months. With plain names each name is laid on the same name. | required |
| `now` | The bar you are on, which is lit: a date inside it, or its name. With a date the card adds "today" or "this month". | the last bar with a number |
| `format` | `'money'`, `'number'` or `'percent'`. Percent takes 82 for 82%. The card then shows averages instead of sums, and the change in points. | `'number'` |
| `currency` | Three letters, such as `'EUR'`. Only for money. | `'USD'` |
| `locale` | How numbers and dates are written, such as `'de-DE'`. | `'en-US'` |
| `timeZone` | The zone for times that end in `Z` or an offset. Other times are shown as you write them. | `'UTC'` |
| `height` | Pixels of the drawing with its names. | 280, 281 and 262 for Soft, Sheet and Two-tone, less when narrow. Halves and Ledge are as high as their bars need, about 300 to 480 |
| `labels` | Your own words, any of: `up` (`'Up {change} on {previous}'`), `down`, `same`, `points` (`'{change} points'`, for percent), `total`, `range` (`'{from} to {to}'`), `noData`, `empty`. | English |

Hours, days, weeks, months and years need no setting: the distance between the bars decides how a date is written.

**A week that is still running** is compared with the same days of the week before, not with all seven. Leave the days to come out of `series`, or give them `null`: last week still shows there.

**The change** is in percent. Where the period before was nothing or below zero, it is the amount itself.

Soft, Sheet and Two-tone answer to pointing, tapping and the arrow keys: the head shows both amounts of that day, and at rest those of the whole period. Halves and Ledge answer to a press: bodies that grow would dance under a passing mouse. In Halves the pressed bar opens and shows both its amounts; at rest that is the bar you are on. In Ledge the others step back and the head speaks of that bar. A second press or Escape lets it go. The bodies take 0.4 seconds to move, or none if the visitor asked for less motion.

Home and End go to the first and the last bar. All bars together take one press of Tab. Screen readers hear the date, both amounts and the change.

## What it cannot do

- Amounts below zero. Soft, Sheet, Two-tone and Halves draw them without size, but the words say the real amount and the real change. Ledge draws the difference, so it is right there too.
- More than two periods, an axis, a target, or a click that does something of your own.
- Very many bars. Up to 12 look good at 340 px and up to 31 still work. With a month Halves shows only the words of the chosen day, Ledge only the largest differences, and Soft, Sheet and Two-tone leave out the changes under the days.
- In Halves a day without an amount in either period has nothing to press. The arrow keys reach it.
- All names of dates side by side in a narrow box: then every second or third one shows. Names of things are cut short with dots. The whole name stands above when you point at the bar, or in Ledge when you press it. In Halves only screen readers hear it.
- Two periods that do not begin on the same kind of day. The first date is laid on the first date, whatever weekday it is.
- Quarters as dates. Write them as names: `'Q1'`.
- Loading or error states.
- Text from right to left inside the drawing: time always runs from left to right, and in Halves the period before is always on the left.
- Old browsers. It needs `light-dark()`, container queries and relative colours. Tested on Linux in Chrome. Not tested in Firefox or Safari.
