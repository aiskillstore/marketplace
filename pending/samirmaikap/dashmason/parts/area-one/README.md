# One area

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/area-one

One amount that adds up: revenue by the hour, guests by the day, sales by the month. Three designs with the same props, so you swap one for another by changing the import.

## Use it

```tsx
import '../theme.css';
import { AreaOneSoft } from './soft';

<AreaOneSoft
  title="Revenue today"
  hint="Up 6.2% on yesterday"
  format="money" currency="USD" locale="en-US"
  series={{ name: 'Revenue', points: [{ x: '2026-12-19T00:00', y: 0 }, { x: '2026-12-19T02:00', y: 210 }, { x: '2026-12-19T04:00', y: 390 }] }}
/>
```

Every `y` is the sum so far, not what came in since the point before. Copy the files of the design you want, and with every design `data.ts` and `drawing.ts`:

| Design | What it is | Its files |
| --- | --- | --- |
| `AreaOneSoft` | A full area on a soft block, with a ring at the time you are on. | `soft.tsx`, `soft.css`, `shared.*` |
| `AreaOneSheet` | One sheet, and the chosen time is a strip that comes forward. | `sheet.tsx`, `sheet.css`, `shared.*` |
| `AreaOneTwoTone` | What came before is one block of colour, the chosen time the other. | `two-tone.tsx`, `two-tone.css`, `shared.*` |

`shared.*` is `shared.tsx` and `shared.css`.

The card is as wide as the box you put it in, from 340 px up. Set `--ui-brand` on the same element as `data-theme`, or on `:root`, and every colour follows.

## Props

| Prop | What it is | Without it |
| --- | --- | --- |
| `title` | The heading, also the name of the card for screen readers. | required |
| `series` | `{ name, points: [{ x, y }] }`. `x` is an ISO date or time, `y` the sum at that time, or `null` where it is not known. | required |
| `hint` | A line under the total, such as how it compares. | nothing |
| `trend` | `'up'` or `'down'`: a small arrow before the hint in Soft, Sheet and Two-tone. | no arrow |
| `format` | `'money'` or `'number'`. | `'number'` |
| `currency` | Three letters, such as `'EUR'`. Only for money. | `'USD'` |
| `locale` | How numbers and times are written, such as `'de-DE'`. | `'en-US'` |
| `timeZone` | The zone for times that end in `Z` or an offset. Other times are shown as you write them. | `'UTC'` |
| `height` | Pixels. Of the whole card in Strata, of the drawing in the other three. | 452, and 230 or 180 in a narrow box |
| `labels` | Your own words, any of: `empty`, `stretch`, `until`, `time`, `amount`, `layers`. `{from}`, `{to}` and `{time}` stand for times, `{title}` for the title. | English |

Times are moments: with points at 00:00 and 02:00 the first step is what came in between them. Dates, months and years stand for the whole of them, and the sum begins at zero before the first one.

Cents show only if one of the sums has some.

In Strata you press a layer, or walk with the arrow keys, Home and End and press Enter. A second press or Escape brings the total back. In the other three you point, tap or use the arrow keys, and screen readers get all numbers as a table.

## What it cannot do

- More than one amount. For parts on each other take the part Areas on each other.
- A sum that starts somewhere else than zero and still counts as new: what was there before the first point is left out of the first step.
- More than four layers in Strata. Small neighbours are joined until four are left, and a layer ends only where the sum never went back behind it, so every layer is a real amount.
- A scale in Strata. The amounts are written on the layers instead.
- Zooming, scrolling, or picking a range of time.
- Loading or error states.
- Two points at the same time: the last one counts. Points with a time that cannot be read are left out.
- Old browsers. It needs `light-dark()`, container queries and relative colours. Tested in Chrome on Linux only.
- Text from right to left inside the drawing: time always runs from left to right.
