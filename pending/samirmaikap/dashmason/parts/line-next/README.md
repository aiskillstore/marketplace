# What comes next

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/line-next

What happened so far, and what is expected after it: a likely amount for each month, week, day or hour to come, between the least and the most it can become. Three designs with the same props, so you swap one for another by changing the import.

## Use it

```tsx
import '../theme.css';
import { LineNextSoft } from './soft';

<LineNextSoft
  title="What comes next"
  format="money" currency="USD" locale="en-US"
  series={{ name: 'Revenue', points: [{ x: '2026-10', y: 341600 }, { x: '2026-11', y: 398500 }] }}
  expected={{ points: [{ x: '2026-12', y: 452000, low: 421000, high: 483000 }, { x: '2027-01', y: 318000, low: 276000, high: 361000 }] }}
/>
```

At rest the card shows the first time to come. Copy the files of the design you want, and with every design `data.ts`:

| Design | What it is | Its files |
| --- | --- | --- |
| `LineNextSoft` | A line, then a dotted one in a soft band, with a ring on the time you are on. | `soft.tsx`, `soft.css`, `shared.*`, `drawing.ts` |
| `LineNextSheet` | One sheet of lines, and the chosen time is a strip that comes forward. | `sheet.tsx`, `sheet.css`, `shared.*`, `drawing.ts` |
| `LineNextTwoTone` | What is known is an area in one colour, what is not in the other. | `two-tone.tsx`, `two-tone.css`, `shared.*`, `drawing.ts` |

`shared.*` is `shared.tsx` and `shared.css`.

The card is as wide as the box you put it in, from 340 px up. Slots looks best from 680 px on: there the figures stand in the balls. Set `--ui-brand` on the same element as `data-theme`, or on `:root`, and every colour follows.

## Props

| Prop | What it is | Without it |
| --- | --- | --- |
| `title` | The heading, also the name of the card for screen readers. | required |
| `series` | `{ name, points: [{ x, y }] }`: what happened. `x` is an ISO date or time, `y` the amount, or `null` where it is not known. | required |
| `expected` | `{ points: [{ x, y, low, high }] }`: the likely amount, the least and the most. Without `low` or `high` it is the likely amount. | required, the list can be empty |
| `format` | `'money'`, `'number'` or `'percent'`. Percent takes 82 for 82%. | `'number'` |
| `currency` | Three letters, such as `'EUR'`. Only for money. | `'USD'` |
| `locale` | How numbers and times are written, such as `'de-DE'`. | `'en-US'` |
| `timeZone` | The zone for times that end in `Z` or an offset. Other times are shown as you write them. | `'UTC'` |
| `height` | Pixels. Of the whole card in Slots, of the drawing in the other three. | 436, and 220 or 180 in a narrow box |
| `labels` | Your own words, any of: `happened`, `expected`, `happenedIn`, `likelyIn`, `range`, `atMost`, `atLeast`, `change`, `before`, `empty`, `time`, `likely`, `buttons`. `{time}`, `{low}`, `{high}` and `{title}` are filled in. | English, with "in", "on" or "at" as the times need it |

You can pass the whole plan as `expected`. As soon as a time has happened, its plan is left out by itself.

Cents show only if one of the amounts has some.

In Slots you press a time, or walk with the arrow keys, Home and End. In the other three you point, tap or use the arrow keys, and screen readers get all amounts as a table.

## What it cannot do

- Work out what comes next. It draws the amounts you give it.
- Two lines, or a second plan beside the first.
- Show a gap. Every time gets the same room, so a month without an amount is left out and its neighbours stand side by side.
- A scale in Slots. The amounts stand in the balls and at the top.
- Zooming, scrolling, or picking a range of time.
- Loading or error states.
- Two points at the same time: the last one counts. Points with a time that cannot be read are left out.
- With more than about 30 times the places to press in Slots get narrower than a finger. The arrow keys reach each one.
- Old browsers. It needs `light-dark()`, container queries and relative colours. Tested in Chrome on Linux only.
- Text from right to left inside the drawing: time always runs from left to right.
