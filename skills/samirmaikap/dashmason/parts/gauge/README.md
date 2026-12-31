# In the good range

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/gauge

Three designs for one number on a scale of ranges: is it good, fair or bad, and how far is it from the next range? All take the same props, so you change the design by changing one import.

- `GaugeSoft`: the scale is a thick arc. A round button lies where the value is.
- `GaugeSheet`: one sheet with a line round it. The scale runs from edge to edge, and the value comes forward over it.
- `GaugeTwoTone`: the scale stands up. Every range is as tall as it is long, beside its name.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { GaugeSoft } from './gauge/soft';

<GaugeSoft
  title="Time to pack an order"
  value={34}
  usual={42}
  unit="min"
  ranges={[
    { label: 'Good', to: 40, tone: 'good' },
    { label: 'Slow', to: 60, tone: 'fair' },
    { label: 'Too slow', to: 90, tone: 'bad' },
  ]}
/>;
```

Your own colour: set `--ui-brand` on `<html>`, or on any element that also has `data-theme`. Dark: `data-theme="dark"`.

What each design needs beside `theme.css`:

| Design | Files |
| --- | --- |
| Soft | `soft.tsx`, `soft.css`, `everyday.tsx`, `everyday.css`, `shared.ts` |
| Sheet | `sheet.tsx`, `sheet.css`, `everyday.tsx`, `everyday.css`, `shared.ts` |
| Two-tone | `two-tone.tsx`, `two-tone.css`, `everyday.tsx`, `everyday.css`, `shared.ts` |

## Props

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `title` | `string` | required | The name on the card, such as "Time to pack an order". |
| `value` | `number \| null` | required | The number now. `null` when there is none yet. |
| `ranges` | `GaugeRange[]` | required | Two to four ranges, from low to high: `{ label, to, tone }`. Each begins where the one before it ends. `tone` is `good`, `fair` or `bad`. |
| `from` | `number` | `0` | Where the scale begins. |
| `usual` | `number \| null` | none | What the number usually is. Without it there is no "Usual" button, and the card names the range instead of the difference. |
| `unit` | `string` | none | What the number counts, such as "min" or "°C". With `format="number"`. |
| `format` | `'number' \| 'money' \| 'percent'` | `number` | How numbers are written. `percent` takes 82 for 82%. |
| `digits` | `number` | as many as `value` and `usual` have | Digits after the point. |
| `locale` | `string` | `en-US` | The language and habits for numbers. |
| `currency` | `string` | `USD` | The currency, with `format="money"`. |
| `emptyText` | `string` | `Nothing yet` | Words in place of the number when `value` is `null`. |
| `error` | `string` | none | Words in place of the number when it could not be loaded. |
| `labels` | `Partial<GaugeLabels>` | English | The words that the card writes itself, see below. |
| `defaultSelected` | `number \| null` | `null` | The range that is pressed at first, counted from 0. |
| `selected` | `number \| null` | none | The range that is pressed, when you want to steer it yourself. |
| `onSelect` | `(index: number \| null) => void` | none | Somebody pressed a range, or let go of it. |

## Words

`labels` replaces any of these. The words in braces are filled in for you.

```ts
{ usual: 'Usual', empty: 'Nothing yet',
  // The value against the usual one. The second pair is for scales that are good in the middle
  better: '{difference} better than usual', worse: '{difference} worse than usual',
  lower: '{difference} lower than usual', higher: '{difference} higher than usual',
  same: 'Same as usual',
  // While "Usual" is pressed
  lessThanNow: '{difference} less than now', moreThanNow: '{difference} more than now', sameAsNow: 'Same as now',
  // The ranges
  upTo: 'up to {to}', between: '{from} to {to}',
  left: '{difference} left', away: '{difference} away', over: '{difference} over', short: '{difference} short',
  points: { one: '{count} point', other: '{count} points' },
  // Only heard by a screen reader
  ranges: '{title}, the ranges', here: 'Now in this range' }
```

For a time, "faster" and "slower" read better than "better" and "worse": `labels={{ better: '{difference} faster than usual', worse: '{difference} slower than usual' }}`. `points` can have a form for every kind of number that your language knows.

## Good to know

- **The tones say what is better.** Good first and bad last: less is better. The other way round: more is better. Good in the middle: neither, and the card says "higher" or "lower".
- A number on a border belongs to the better one of its two ranges.
- Both numbers are rounded before the difference is taken, so it is always the difference that can be read off.
- A number outside the scale stops at the end of the drawing. The words still say the true number.
- Press a range to read how far away it is: "6 min left", "6 min away", "2 min over". Press "Usual" to see the usual value in place of the one now. The card keeps its height.
- "Usual" is one stop for the Tab key and the ranges are the next. The arrow keys, Home and End walk over the ranges, Enter and the space bar press, and Escape lets go of everything.
- A range that is too thin for its name stays without it in Slice and Weight. Its name and distance stand in the sentence when it is pressed, and when the value is in it.
- Limits from a million on are written short, such as "$250M". The number itself never is.
- Colour never says something alone. The range is always named, and in Soft, Sheet and Two-tone there is a sign beside the sentence.
- Slice, Cutaway and Weight are at most 640 px wide, the other three at most 720 px. All are made for 340 px and more, and still work at 300 px.
- In Sheet and Two-tone the mark of the value stands out over the side of the card, up to 12 px. Leave that much room around it.
- All are client components, because they measure themselves. They are drawn on the server too.

## What it cannot do

- **Two to four ranges.** One range is no scale, and with five or more the names get too small a place.
- **Short names.** One word of more than about 12 letters breaks in Cutaway at 340 px.
- The scale is even. A value of 3 on a scale to 10,000 stands at the very beginning.
- One value and one usual value. No target line, no second value, no history.
- No loading state and no "Try again" button. Show your own placeholder until the number is there.
- The card is no link. Put your own link beside it.
- It needs a browser with `light-dark()`, relative colours and container queries: Chrome 123, Safari 17.5, Firefox 128 or newer.
