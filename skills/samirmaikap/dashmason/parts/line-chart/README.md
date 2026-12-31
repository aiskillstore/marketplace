# Line chart

In this project: Soft, Sheet, Two-tone and Nest. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/line-chart

One line, or two to compare: today and yesterday, this year and last year. Four designs with the same props, so you swap one for another by changing the import.

## Use it

```tsx
import '../theme.css';
import { LineSoft } from './soft';

<LineSoft
  title="Revenue today"
  format="money" currency="USD" locale="en-US"
  series={{ name: 'Today', points: [{ x: '2026-12-23T00:00', y: 0 }, { x: '2026-12-23T02:00', y: 410 }] }}
  compareWith={{ name: 'Yesterday', points: [{ x: '2026-12-22T00:00', y: 0 }, { x: '2026-12-22T02:00', y: 320 }] }}
/>
```

Copy the files of the design you want, and with every design `shared.tsx`, `shared.css`, `data.ts` and `drawing.ts`:

| Design | What it is | Its files |
| --- | --- | --- |
| `LineSoft` | A thick round line on a soft block. | `soft.tsx`, `soft.css` |
| `LineSheet` | Two lines on one sheet, the chosen time is a strip. | `sheet.tsx`, `sheet.css` |
| `LineTwoTone` | Each line is a block of colour. | `two-tone.tsx`, `two-tone.css` |
| `LineNest` | Two shapes around one middle line. | `nest.tsx`, `nest.css`, `plain.*`, `sheets.*` |

`plain.*` and `sheets.*` are a `.tsx` and a `.css` each.

The chart is as wide as the box you put it in, from 340 px up. Set `--ui-brand` on the same element as `data-theme`, or on `:root`, and every colour follows.

## Props

| Prop | What it is | Without it |
| --- | --- | --- |
| `title` | The heading, also the name of the chart for screen readers. | required |
| `series` | The main line: `{ name, points: [{ x, y }] }`. `x` is an ISO date or time, `y` a number, or `null` for a gap. | required |
| `compareWith` | A second line of the same shape. Its first point is laid under the first point of `series`. | one line |
| `now` | Points of `series` after this time are not drawn. | the last point with a number |
| `format` | `'money'`, `'number'` or `'percent'`. Percent takes 82 for 82%. | `'number'` |
| `currency` | Three letters, such as `'EUR'`. Only for money. | `'USD'` |
| `locale` | How numbers and times are written, such as `'de-DE'`. | `'en-US'` |
| `timeZone` | The zone for times that end in `Z` or an offset. Other times are shown as you write them. | `'UTC'` |
| `parts` | Only Contours: what `series` is made of, `[{ name, share }]`, from the top layer down. The shares are set against each other, so 42 and 26 or 0.42 and 0.26 are the same. | one layer |
| `height` | Pixels from the lowest to the highest value. | 200, in a narrow box 170, Night 228 |
| `labels` | Your own words, any of: `ahead`, `behind`, `same`, `notYet`, `noData`, `empty`, `time`, and for Stairs `by` and `stretch`. `{amount}` stands for the difference, `{time}`, `{from}` and `{to}` for times. | English |

Hours, days, weeks, months and years need no setting: the distance between the points decides how a time is written.

Pointing, tapping or the arrow keys read the value at a time. Home and End go to the first and the last one. Screen readers hear every value, and get all numbers as a table.

## What it cannot do

- More than two lines.
- Points of the two lines at different distances, such as hours against days. A point goes to the nearest moment within half a step, others get a moment of their own.
- A scale that does not begin at zero. Small changes of a large number look flat.
- Zooming, scrolling, or picking a range of time.
- Loading or error states.
- Names on the lines where nothing is free: a name is left out rather than laid over a line. The words above the drawing always have it.
- Two shapes that cross again and again (Two-tone and Night): the second shape stays in front, and the edge of the main one is drawn over it.
- Night draws its hills on past the first and the last number, up to the edge of the card, so the lamp has room there. That last bit of hill shows no numbers.
- Amounts below zero in Nest and Horn: a shape cannot be thinner than nothing, so only the words above the drawing show them.
- More than five `parts` in Contours: the colours begin again.
- Contours gives every part the same share at all times. It does not know how the parts changed over the day.
- Corner needs a free corner at the top left. Where the lines come too close to the words, the words go above the drawing.
- Stairs shows a line that begins at zero as what came in from one point to the next, so its first step ends at the second point. Any other line has one step for each point.
- Two points at the same time: the last one counts. Points with a time that cannot be read are left out.
- Old browsers. It needs `light-dark()`, container queries and relative colours. Tested on Linux in Chrome, in Firefox and in WebKit, the engine of Safari. Not tested in Safari itself.
- Text from right to left inside the drawing: time always runs from left to right.
