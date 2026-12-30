# Shares

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/area-share

How a whole splits up, and how that split changes: revenue by sales channel, bookings by kind of guest, subscriptions by plan. Three designs with the same props, so you swap one for another by changing the import.

## Use it

```tsx
import '../theme.css';
import { ShareSoft } from './soft';

<ShareSoft
  title="Share of revenue"
  series={[
    { name: 'Online store', points: [{ x: '2026-11', y: 178400 }, { x: '2026-12', y: 135558 }] },
    { name: 'Wholesale', points: [{ x: '2026-11', y: 93500 }, { x: '2026-12', y: 69285 }] },
  ]}
/>
```

You give amounts, the design works out the shares. It is as wide as the box you put it in, from 340 px up. Set `--ui-brand` on the same element as `data-theme`, or on `:root`, and every colour follows.

## The designs and their files

Every design needs `shared.tsx`, `shared.css`, `data.ts` and `drawing.ts`, and these:

| Design | Import | Files | Shows |
| --- | --- | --- | --- |
| Soft | `ShareSoft` | `soft.tsx`, `soft.css`, `everyday.tsx`, `everyday.css` | all parts on each other, up to 100% |
| Sheet | `ShareSheet` | `sheet.tsx`, `sheet.css`, `everyday.tsx`, `everyday.css` | a line for each part, all to one scale |
| Two-tone | `ShareTwoTone` | `two-tone.tsx`, `two-tone.css`, `everyday.tsx`, `everyday.css` | one part against all the others together |

## Props

| Prop | What it is | Without it |
| --- | --- | --- |
| `title` | The heading, also the name of the card for screen readers. | required |
| `series` | The parts: `{ name, points: [{ x, y }] }`, each with a different name. `x` is an ISO date or time (`'2026-12'`, `'2026-12-19'`, `'2026-12-19T14:00'`) or a plain name such as `'2025'`. `y` is an amount, or `null` if there is none. `icon` is any icon that takes its colour from `currentColor`; only Soft shows it, and without it the first letter of the name. | required |
| `selected` | The name of the part that stays chosen, or `null`. Then you keep it yourself and change it in `onSelect`. | the card keeps it |
| `defaultSelected` | The part that is chosen at the start. | the largest one at the last moment is in front |
| `onSelect` | Called with the name of the part somebody pressed. Dome calls it with `null` when the chosen part is pressed again. | nothing is called |
| `locale` | How shares and dates are written, such as `'de-DE'`. | `'en-US'` |
| `timeZone` | The zone for times that end in `Z` or an offset. Other times are shown as you write them. | `'UTC'` |
| `height` | Pixels of the drawing: the block of bands, all lines of Sheet together, or the largest height of the dome. | 150 to 216, Sheet 58 for each part, Dome up to 380 |
| `labels` | Your own words, any of: `up` (`'{name}, up from {was} in {then}'`), `down`, `same`, `at` (`'{name} in {when}'`), `spoken`, `spokenOnce`, `rest` (Two-tone), `moment`, `parts`, `empty`. | English |

Hours, days, weeks, months and years need no setting: the distance between the moments decides how a date is written.

In Soft, Sheet and Two-tone you point at a moment, tap it or walk there with the arrow keys, and every figure is that of the moment. A press on a part brings it to the front, standing on zero. In Dome you point at a part to read it, and a press keeps it while the others go pale. Tab goes from part to part, and so do the arrow keys, Home and End. Screen readers hear every share.

## What it cannot do

- Show how much there was in all. A year that doubled looks like a year that halved if the split is the same.
- Amounts below zero. They count as nothing, because a share below zero cannot be drawn.
- A moment with no amount at all: it keeps the split of the moment before.
- Shares that jump up and down from month to month look restless in Dome, because every border moves with all the parts before it. It is best with a split that shifts slowly.
- Many parts. Soft and Sheet give each part a line of its own, so more than about eight make a long card. In Dome a part that is too thin for its name has it in a row under the drawing, and from the sixth part on the colours come round again in lighter and darker steps.
- Read a share between the first and the last moment in Dome. They are drawn, but only the other three write them.
- Always add up to 100% in whole percents: 33%, 33% and 33% are written as they are.
- Quarters as dates. Write them as names: `'Q1'`.
- Loading or error states.
- Text from right to left inside the drawing: time always runs from left to right.
- Old browsers. It needs `light-dark()`, container queries and relative colours. Tested in Chrome on Linux only.
