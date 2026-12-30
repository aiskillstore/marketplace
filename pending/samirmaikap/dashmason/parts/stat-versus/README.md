# This week and last week

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/stat-versus

Three designs for two weeks beside each other. All take the same props, so you change the design by changing one import.

- `StatVersusSoft`: this week large in a soft block, last week beside it, and the days in pairs below.
- `StatVersusSheet`: this week comes forward over last week, with the days on the same sheet.
- `StatVersusTwoTone`: two weeks as two joined blocks, and every day as a pair of the two.

A press on a day says what it brought, and how much more or less than the same day last week.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { StatVersusSoft } from './stat-versus/soft';

<StatVersusSoft
  label="Revenue this week"
  format="money"
  history={[11204.6, 14210.4, 15902.75, 12640.2, 16118.3, 17345.1, 18420.5]}
  previous={[10890.3, 13620.75, 16480.1, 13075.4, 14920.6, 15610.85, 16842.2]}
  dates={['2026-12-13', '2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19']}
/>;
```

The card adds the days up. `null` in `history` is a day that has not come yet.

Your own colour: set `--ui-brand` on `<html>`, or on any element that also has `data-theme`. Dark: `data-theme="dark"`.

What each design needs beside `theme.css`:

| Design | Files |
| --- | --- |
| Soft | `soft.tsx`, `soft.css`, `everyday.tsx`, `everyday.css`, `shared.tsx` |
| Sheet | `sheet.tsx`, `sheet.css`, `everyday.tsx`, `everyday.css`, `shared.tsx` |
| Two-tone | `two-tone.tsx`, `two-tone.css`, `everyday.tsx`, `everyday.css`, `shared.tsx` |

## Props

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `label` | `string` | required | The name of the figure, such as "Revenue this week". Swell shows it only to a screen reader, see below. |
| `history` | `(number \| null)[]` | required | What each day of this week brought, first day first. `null` for a day that has not come. |
| `previous` | `(number \| null)[] \| null` | none | The same days of last week, in the same order. Without it nothing is compared. |
| `dates` | `string[]` | required | The days of `history`, as ISO dates such as `2026-12-19`. One for every entry. |
| `format` | `'number' \| 'money'` | `number` | How the figures are written. |
| `digits` | `number` | by format | Digits after the point. |
| `currency` | `string` | `USD` | The currency, with `format="money"`. |
| `locale` | `string` | `en-US` | The language and habits for numbers and dates. |
| `timeZone` | `string` | `UTC` | For times that end in `Z` or an offset: the zone they are shown in. Other times are shown as they are written. |
| `dateFormat` | `Intl.DateTimeFormatOptions` | the short weekday | How a day is written in the drawing, for example `{ month: 'short' }` for twelve months. |
| `currentName` | `string` | `this week` | What the texts call the time shown, for example "this year". |
| `previousName` | `string` | `last week` | What the texts call the time before it. |
| `error` | `string` | none | Words in place of the figure when it could not be loaded. |
| `labels` | `Partial<StatVersusLabels>` | English | The words that the card writes itself, see below. |
| `onSelect` | `(index: number \| null) => void` | none | Somebody pressed a day: its place in `history`. `null` when the whole week is back. |

## Words

`labels` replaces any of these. The words in braces are filled in for you. Every text can also use `{label}`, `{current}` and `{previous}`, and `entry` can use `{day}` and `{month}`.

```ts
{ now: '{current}', entry: '{name}, {date}',
  change: '{change} on {previous}', soFar: '{change} on the same days {previous}',
  same: 'The same as {previous}', alone: 'Nothing from {previous} to compare with',
  none: 'No figure yet',
  before: '{previous}', beforeSoFar: '{previous} to {name}', beforeEntry: '{name} {previous}' }
```

## Good to know

- When the week is not over, only the days that have both figures are held against each other, and the words say so.
- Swell draws the **difference**, not the amount. The way out is on one scale for all days, and the largest difference reaches furthest. Two weeks that are 4% apart can look very different, so always read the numbers.
- A day that brought less bites in at most 24 px, as the words stand on the disc. If one day brought far less, all days get smaller with it.
- Swell has no room for the name of the figure. Put a heading near it, or use `labels={{ now: '{label}' }}`.
- Swell writes as many names as fit round the disc. The other days are dots, and all of them can be pressed.
- With the keyboard: Tab to the card, then the arrow keys, Home and End. Escape brings the whole week back.
- The width comes from its place. Swell draws up to a card of 480 px, and a wider card has more air. The everyday designs put last week beside this week from 440 px, and below it when there is less room.
- A long figure gets smaller, it is never cut.
- All designs are client components and are drawn on the server too, with the same words in every time zone.

## What it cannot do

- They need about 340 px.
- No loading state and no "Try again" button. Show your own placeholder until the figures are there.
- It compares two times, not three.
- About 31 days stay readable. For a longer time, add some of them up first.
- It needs a browser with `light-dark()`, relative colours and container queries: Chrome 123, Safari 17.5, Firefox 128 or newer.
