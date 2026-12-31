# One figure

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/stat-one

Three designs for one important figure and how it came about during the day. All take the same props, so you change the design by changing one import.

- `StatOneSoft`: a round icon, one large figure, and the day as bars in a soft block.
- `StatOneSheet`: the figure on a sheet that comes forward, and the day below it.
- `StatOneTwoTone`: the figure in a block of colour, joined to the day below it.

A press on a time says how much came in by then, or in that part of the day.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { StatOneSoft } from './stat-one/soft';

<StatOneSoft
  label="Revenue today"
  format="money"
  history={[2480, 4430, 5930, 5580.5]}
  dates={['2026-12-19T08:00', '2026-12-19T10:00', '2026-12-19T12:00', '2026-12-19T14:00']}
  asOf="2026-12-19T14:06"
  previous={17345.1}
/>;
```

`history` is what each step brought. The card adds the steps up.

Your own colour: set `--ui-brand` on `<html>`, or on any element that also has `data-theme`. Dark: `data-theme="dark"`.

What each design needs beside `theme.css`:

| Design | Files |
| --- | --- |
| Soft | `soft.tsx`, `soft.css`, `everyday.tsx`, `everyday.css`, `shared.tsx` |
| Sheet | `sheet.tsx`, `sheet.css`, `everyday.tsx`, `everyday.css`, `shared.tsx` |
| Two-tone | `two-tone.tsx`, `two-tone.css`, `everyday.tsx`, `everyday.css`, `shared.tsx` |

`icons.tsx` holds the icons of the demo. The files that begin with `demo` or `check` are not needed in your project.

## Props

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `label` | `string` | required | The name of the figure, such as "Revenue today". Lap shows it only to a screen reader, see below. |
| `history` | `number[]` | required | What each step of the day brought, oldest first. A step below zero is fine, for example when more was given back than sold. |
| `dates` | `string[]` | required | When each step ended, as an ISO time such as `2026-12-19T14:00`. One for every entry in `history`. |
| `value` | `number \| null` | the sum of `history` | The figure so far, when it is not exactly that sum. `null` when it is not known yet. |
| `previous` | `number \| null` | none | The whole of the time before, such as all of yesterday. Without it nothing is compared. |
| `asOf` | `string` | the last of `dates` | When the figure was read. |
| `format` | `'number' \| 'money'` | `number` | How the figure is written. |
| `digits` | `number` | by format | Digits after the point. |
| `currency` | `string` | `USD` | The currency, with `format="money"`. |
| `locale` | `string` | `en-US` | The language and habits for numbers and times. |
| `timeZone` | `string` | `UTC` | For times that end in `Z` or an offset: the zone they are shown in. Other times are shown as they are written. |
| `dateFormat` | `Intl.DateTimeFormatOptions` | hours and minutes | How the times in `dates` are written, for example `{ day: 'numeric', month: 'short' }`. |
| `currentName` | `string` | `today` | What the texts call the time shown, for example "this month". |
| `previousName` | `string` | `yesterday` | What the texts call the time before it, for example "November". |
| `icon` | `ReactNode` | none | Soft, Sheet and Two-tone: any icon that takes its colour from `currentColor`. |
| `error` | `string` | none | Words in place of the figure when it could not be loaded. |
| `labels` | `Partial<StatOneLabels>` | English | The words that the card writes itself, see below. |
| `onSelect` | `(index: number \| null) => void` | none | Somebody pressed a time: its place in `history`. `null` when the whole day is back. |

## Words

`labels` replaces any of these. The words in braces are filled in for you. Every text can also use `{label}`, `{current}` and `{previous}`.

```ts
{ now: '{current}, {time}', asOf: '{date}, {time}',
  by: 'By {time}', span: '{from} to {to}', until: 'Until {to}',
  more: 'More than {previous}', up: 'Up {change} on {previous}',
  same: 'The same as all of {previous}', part: '{share} of {previous}',
  share: '{share} of {current}', alone: 'Nothing from {previous} to compare with',
  below: 'Below zero {current}',
  turn: 'One full turn is all of {previous}, {money}', turnAlone: 'One full turn is {current} so far',
  goal: 'All of {previous}, {money}', empty: 'Nothing yet' }
```

## Good to know

- The figure is compared with **all** of the time before, and the words say so. For yesterday up to the same hour, give that amount as `previous` and your own `up`, `part`, `turn` and `goal`.
- When it is behind, the card says "59% of yesterday" and not "Down 41%", because the day is not over.
- Lap has no room for the name of the figure. Put a heading near it, or use `labels={{ now: '{label}, {time}' }}`. That text may take two lines.
- Lap joins small steps until each part has room for its time, so it shows at most four parts. A press says from when to when.
- Snowball and the three everyday designs write as many times as fit. All steps can still be pressed.
- With the keyboard: Tab to the card, then the arrow keys, Home and End. Escape brings the whole day back.
- The width comes from its place. Lap draws its ring up to 400 px wide, Snowball its balls up to a card of 480 px, and a wider card has more air.
- A long figure gets smaller, it is never cut. A long name ends in dots, with the whole name when the mouse rests on it.
- All designs are client components and are drawn on the server too, with the same words in every time zone.

## What it cannot do

- They need about 340 px.
- No loading state and no "Try again" button. Show your own placeholder until the figures are there.
- From about twice yesterday the ring of Lap is coral all round, and its hours cannot be pressed any more.
- About 31 steps stay readable. For a longer time, add some of them up first.
- A figure below zero is written, but not drawn.
- It needs a browser with `light-dark()`, relative colours and container queries: Chrome 123, Safari 17.5, Firefox 128 or newer.
