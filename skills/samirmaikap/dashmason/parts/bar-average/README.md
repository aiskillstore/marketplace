# Days and their average

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/bar-average

Was today a good day, or only a Saturday? Every day stands beside the average of the seven days up to it, so you see which days carry the week and where the average itself goes. Three designs with the same props, so you swap one for another by changing the import.

## Use it

```tsx
import '../theme.css';
import { BarAverageSoft } from './soft';

<BarAverageSoft
  title="Revenue per day"
  format="money" currency="USD" locale="en-US"
  now="2026-12-19"
  series={{ name: 'Revenue', points: [{ x: '2026-12-17', y: 16118.3 }, { x: '2026-12-18', y: 17345.1 }, { x: '2026-12-19', y: 18420.5 }] }}
/>
```

Send more days than you want to see. The chart draws the last ones, and the earlier ones count for their averages. For 14 days and an average of 7 send 27 days, then every average is whole, and so is the one a week before.

The chart is as wide as the box you put it in, from 340 px up. Set `--ui-brand` on the same element as `data-theme`, or on `:root`, and every colour follows.

## The designs and their files

Every design needs `shared.tsx`, `shared.css`, `data.ts` and `drawing.ts`, and these:

| Design | Import | Files | Shows |
| --- | --- | --- | --- |
| Soft | `BarAverageSoft` | `soft.tsx`, `soft.css`, `everyday.tsx`, `everyday.css` | a bar for each day, the average as a line across, and an arrow where the average goes |
| Sheet | `BarAverageSheet` | `sheet.tsx`, `sheet.css`, `everyday.tsx`, `everyday.css` | one row for each day with its amount, and the day you are on stands in front |
| Two-tone | `BarAverageTwoTone` | `two-tone.tsx`, `two-tone.css`, `everyday.tsx`, `everyday.css` | every bar is cut at its average: the usual below, what was more above it, or a hollow piece for what was missing |

## Props

| Prop | What it is | Without it |
| --- | --- | --- |
| `title` | The heading, also the name of the chart for screen readers. | required |
| `series` | `{ name, points: [{ x, y }] }`, or a list of them that are added up for each day. `x` is an ISO date or time (`'2026-12-19'`, `'2026-12'`, `'2026-12-19T14:00'`) or a plain name such as `'Week 48'`. `y` is a number, or `null` for a day without one, such as a day you were closed. | required |
| `averageOf` | How many days an average covers, the day itself among them. | `7` |
| `last` | How many days are drawn, counted back from the last one that has a number. | `14` in Pegs, Rack and Notch, `7` in Soft, Sheet and Two-tone |
| `now` | The day you are on: a date, or a name. It is chosen at first, and the words add "today" or "this month". | the last day with a number |
| `format` | `'money'`, `'number'` or `'percent'`. Percent takes 8.5 for 8.5%, and the distance between two of them is written in points. | `'number'` |
| `currency` | Three letters, such as `'EUR'`. Only for money. | `'USD'` |
| `locale` | How numbers and dates are written, such as `'de-DE'`. | `'en-US'` |
| `timeZone` | The zone for times that end in `Z` or an offset. Other times are shown as you write them. | `'UTC'` |
| `height` | Pixels of the drawing under the words. No design gets lower than its words need. | what the design looks best at |
| `labels` | Your own words, any of: `average`, `over`, `under`, `same`, `up`, `down`, `still`, `week`, `above`, `below`, `points`, `noData`, `empty`. `{count}`, `{amount}` and `{time}` are filled in where you put them. | English |

Hours, days, weeks, months and years need no setting: the distance between the points decides how a date is written, and what the average is made of ("Average of 3 months").

## How it counts

- **The first days** have fewer days before them. Their average takes what there is, and the words say so: "Average of 3 days".
- **A day with `null`** does not count. The average of a week with one such day says "Average of 6 days". A day with 0 does count.
- **"Up $629 in a week"** is this average against the one seven days before. It is left out where that one would not be whole.
- **Plain names** such as `'Week 48'` have no unit. The words say "Average of 4", and the line about where the average goes waits for your own: `labels={{ average: 'Average of {count} weeks', up: 'Up {amount} in {time} weeks', down: 'Down {amount} in {time} weeks' }}`.
- **After the last number** nothing is drawn, so you can send a whole month before it is over.

One day is always chosen, and the words say its date, its whole amount and its average. In Pegs, Rack and Notch a press chooses another one, the days that make its average light up, and Escape leads back to the first choice. In Soft, Sheet and Two-tone pointing is enough. The arrow keys walk through the days, in Pegs up and down lead to the same weekday one week away, and Home and End go to the first and the last one. All days together take one press of Tab. Screen readers hear the date, the amount, the distance and the average of every day.

Pegs, Rack and Notch move for less than half a second when you choose another day, and not at all for a reader who asked for less movement.

## What it cannot do

- Amounts below zero. They are written as they are and drawn as nothing. For won and lost there is another part.
- Several series beside each other. They are added up.
- Something of your own on a click.
- Very many days. Up to 14 look good at 340 px and up to 31 still work. Then Notch and Sheet get high, a row for each of them, and Pegs gets a row for each week.
- The distance on every peg in a narrow box. It stands there from about 680 px, in short from about 550 px. For the chosen day it stands under the large amount wherever the pegs have no room.
- All names of dates side by side in a narrow box: then Rack, Soft and Two-tone write the first letter, or every second or third name. Names of things are cut short with dots, and the whole name stands above when you choose them.
- Loading or error states.
- Text from right to left inside the drawing: time always runs from left to right.
- Old browsers. It needs `light-dark()`, container queries and relative colours. Tested on Linux in Chrome. Not tested in Firefox and Safari, where the lit field may jump instead of slide.
