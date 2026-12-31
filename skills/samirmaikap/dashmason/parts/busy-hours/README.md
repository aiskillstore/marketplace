# Busy hours

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/busy-hours

When is the most going on? Orders by day and hour, arrivals in a hotel, sign-ins in an app. One week, seven days with 24 hours each. Three designs with the same props, so you swap one for another by changing the import.

## Use it

```tsx
import '../theme.css';
import { BusyHoursSoft } from './soft';

<BusyHoursSoft
  title="Orders by day and hour"
  period="last 4 weeks"
  unit={{ one: 'order', many: 'orders' }}
  locale="en-GB"
  series={{ name: 'Orders', points: [{ x: '2026-12-19T12:00', y: 41 }, { x: '2026-12-19T13:00', y: 42 }, { x: '2026-12-19T14:00', y: 35 }] }}
/>
```

The chart is as wide as the box you put it in, from 340 px up. Set `--ui-brand` on the same element as `data-theme`, or on `:root`, and every colour follows.

## The designs and their files

Every design needs `shared.tsx`, `shared.css`, `data.ts` and `drawing.ts`, and these:

| Design | Import | Files | Shows |
| --- | --- | --- | --- |
| Soft | `BusyHoursSoft` | `soft.tsx`, `soft.css`, `everyday.tsx`, `everyday.css` | every day is a soft block of 24 hours, with the hour and its whole day on top |
| Sheet | `BusyHoursSheet` | `sheet.tsx`, `sheet.css`, `everyday.tsx`, `everyday.css` | the week on one sheet, and the hour you are on comes forward as a flag with its column |
| Two-tone | `BusyHoursTwoTone` | `two-tone.tsx`, `two-tone.css`, `everyday.tsx`, `everyday.css` | the name of each day in a block of colour, joined to its 24 hours |

## Props

| Prop | What it is | Without it |
| --- | --- | --- |
| `title` | The heading, also the name of the chart for screen readers. | required |
| `series` | `{ name, points: [{ x, y }] }`, or a list of them that are added up. `x` is an hour: an ISO time (`'2026-12-19T13:00'`), or a day and an hour (`'Sat 13:00'`). `y` is a number, or `null` for a closed hour. Points of the same weekday and hour are added up, so four weeks of orders make one week. | required |
| `period` | What the numbers span, such as `'last 4 weeks'`. | not written |
| `unit` | What is counted: `{ one: 'order', many: 'orders' }`. | only the number |
| `format` | `'number'` or `'money'`. | `'number'` |
| `currency` | Three letters, such as `'EUR'`. Only for money. | `'USD'` |
| `locale` | How numbers, days and hours are written: `'1 PM'` in `'en-US'`, `'13:00'` in `'en-GB'` and `'de-DE'`. | `'en-US'` |
| `timeZone` | The zone for times that end in `Z` or an offset. Other times are shown as you write them. | `'UTC'` |
| `labels` | Your own words, any of: `most`, `equal`, `other` (Reel and Unfurl), `where` (Soft, Sheet, Two-tone), `empty`. `{amount}`, `{when}` and `{count}` are filled in. | English |

The week starts with the day of your first point. From a week on, all seven days show, and a day without points is a closed one. Less than a week shows only its own days.

One hour is always chosen, at first the busiest one. When two hours have the same number, that is the one of the earlier day. In Reel and Unfurl a press chooses another hour. In Soft, Sheet and Two-tone pointing shows it and a press keeps it. Escape leads back to the busiest one.

| | Left and Right | Up and Down | Home and End |
| --- | --- | --- | --- |
| Soft, Sheet, Two-tone | another hour, and on into the next day | another day | first and last hour |

The whole chart takes one press of Tab. Screen readers hear the day, the hour and the amount. The wheel of the mouse scrolls the page and never turns the chart.

Reel and Unfurl move for less than half a second when you choose another hour, and not at all for a reader who asked for less movement.

## What it cannot do

- Several series beside each other. They are added up.
- Half hours, or a month day by day. It is always one week by the hour.
- Averages. Points of the same hour are added up, so divide them first if you want the average.
- Something of your own on a click.
- Every number at once. Reel shows one hour of all days, and the others one hour and one day.
- Numbers below zero are written, and drawn like an hour with nothing.
- Loading or error states.
- Text from right to left inside the drawing: hours always run from left to right.
- Old browsers. It needs `light-dark()`, container queries and relative colours. Tested on Linux in Chrome. Not tested in Firefox and Safari.
