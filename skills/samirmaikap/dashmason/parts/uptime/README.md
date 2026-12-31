# Days without a fault

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/uptime

How long did everything run without a fault, and which service stopped when? A shop's website and payments over ninety days, the lifts of a hotel, the parts of a software product. Three designs with the same props, so you swap one for another by changing the import.

## Use it

```tsx
import '../theme.css';
import { UptimeSoft } from './soft';

<UptimeSoft
  title="Days without a fault"
  now="2026-12-19"
  days={90}
  services={[
    { name: 'Website', faults: [{ start: '2026-10-03T09:12', minutes: 18 }, { start: '2026-11-08T20:40', minutes: 47 }] },
    { name: 'Payments', faults: [{ start: '2026-12-01T11:05', minutes: 22 }] },
    { name: 'Stock', faults: [] },
  ]}
/>
```

The chart is as wide as the box you put it in, from 340 px up. Set `--ui-brand` on the same element as `data-theme`, or on `:root`, and every colour follows.

## The designs and their files

Every design needs `shared.tsx`, `shared.css`, `data.ts` and `drawing.ts`, and these:

| Design | Import | Files | Shows |
| --- | --- | --- | --- |
| Soft | `UptimeSoft` | `soft.tsx`, `soft.css`, `everyday.tsx`, `everyday.css` | a pale block for each service with a round sign: does it run today? |
| Sheet | `UptimeSheet` | `sheet.tsx`, `sheet.css`, `everyday.tsx`, `everyday.css` | all services on one sheet, and the one with the longest fault comes forward |
| Two-tone | `UptimeTwoTone` | `two-tone.tsx`, `two-tone.css`, `everyday.tsx`, `everyday.css` | name and share in one tone, the days in the other |

## Props

| Prop | What it is | Without it |
| --- | --- | --- |
| `title` | The heading, also the name of the chart for screen readers. | required |
| `services` | A list of `{ name, faults }`. A fault is `{ start, minutes }`: when it began, as an ISO date or time (`'2026-10-21'`, `'2026-10-21T22:25'`, `'2026-10-21T22:25:00Z'`), and how long it lasted. An empty list means no fault. | required |
| `now` | The last day, as an ISO date or time. The days are counted back from here. | required |
| `days` | How many days, with the last one. | `90` |
| `locale` | How numbers, amounts and dates are written, such as `'de-DE'`. | `'en-US'` |
| `timeZone` | The zone whose midnight counts, for times that end in `Z` or an offset. Other times are taken as you write them. | `'UTC'` |
| `labels` | Your own words, any of: `good`, `of`, `today`, `untilToday`, `range`, `longest`, `empty`, and for screen readers `summary`, `fault`, `run`. Words in curly brackets are filled in, such as `'{good} of {days}'`. | English |

What goes on after midnight counts for the next day. Faults of one service on days in a row are one fault with the sum of the minutes. The share is rounded down, so a service that lost one minute never says 100%. The last day counts as a whole day. Faults outside of the days are left out.

At first the longest fault is marked. In Spindle, Crest and Hub a press on another one says how long it was and when, and a second press or Escape leads back. In Crest the times without a fault can be pressed too. In Soft, Sheet and Two-tone pointing is enough. The arrow keys walk through the faults, Home and End go to the first and the last one, and all together take one press of Tab. Screen readers hear every fault with its service, its day and its minutes.

Spindle, Crest and Hub move for 420 ms when you press, and not at all for a reader who asked for less movement.

## What it cannot do

- Say more about a fault than when and how long: no reason, no link, nothing of your own on a click.
- Very many services. Up to five look good at 340 px and eight still work. More than eight repeat the colours.
- Very many faults. In Hub about fifteen have room, and in the everyday designs neighbours of a day become one band.
- Show every number at once. Where a number or a name has no room it is left out, and a press tells it.
- Show a fault of a few minutes in its true size. It gets a least size, or nobody could see it.
- Load faults by itself, or show loading and error states.
- Text from right to left inside the drawing: time always runs from left to right.
- Old browsers. It needs `light-dark()`, container queries and relative colours. Tested on Linux in Chrome. Not tested in Firefox and Safari.
