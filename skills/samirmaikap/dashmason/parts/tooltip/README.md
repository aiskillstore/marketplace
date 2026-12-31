# Tooltip

In this project: Soft, Sheet, Two-tone and Nest. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/tooltip

Four designs that explain a word where it stands. Move onto the word, tab to it or press on it, and its note opens. All take the same props, so you change the design by changing one import.

- `TooltipNest`: a box in a box. The word lies inside its own note.
- `TooltipSoft`: a block with a deep outline, held to its word by a short stem.
- `TooltipSheet`: word and note are one piece in one colour.
- `TooltipTwoTone`: the word is a block that turns deep, and its note stands on it.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { TooltipSoft } from './tooltip/soft';

<div className="card">
  <TooltipSoft note="Returned orders divided by all orders, exchanges not counted">Return rate</TooltipSoft>
  <strong data-tooltip-keep>2.1%</strong>
</div>;
```

The word takes the font and the colour of the text around it. `data-tooltip-keep` marks the figure that belongs to the word: the note never lies on it.

A button that has only an icon gets its name this way:

```tsx
<TooltipSoft kind="button" note="Export orders" onClick={exportOrders}>
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M12 3v12M7 8l5-5 5 5M5 15v4h14v-4" />
  </svg>
</TooltipSoft>
```

Your own colour: set `--ui-brand` on `<html>`, or on any element that also has `data-theme`. Dark: `data-theme="dark"`.

What each design needs beside `theme.css`:

| Design | Files |
| --- | --- |
| Nest | `nest.tsx`, `drawn.tsx`, `drawn.css`, `shapes.ts`, `shared.tsx` |
| Soft | `soft.tsx`, `soft.css`, `everyday.tsx`, `shared.tsx` |
| Sheet | `sheet.tsx`, `sheet.css`, `everyday.tsx`, `shared.tsx` |
| Two-tone | `two-tone.tsx`, `two-tone.css`, `everyday.tsx`, `shared.tsx` |

## Props

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `children` | `ReactNode` | required | The word or the figure that the note explains. With `kind="button"` the icon. |
| `note` | `string` | required | What it means, in one or two sentences. With `kind="button"` the name of the button. |
| `kind` | `'word' \| 'figure' \| 'button'` | `'word'` | In Soft, Sheet and Two-tone a word has a round question mark behind it and a figure has dots under it. In the other seven a word and a figure look the same. |
| `onClick` | `() => void` | none | What the button does. Only with `kind="button"`. |
| `icon` | `ReactNode` | none | A sign in the note. Only Soft shows it. |
| `open` | `boolean` | none | Open or closed, decided by your page. |
| `defaultOpen` | `boolean` | `false` | Open at first, and then it goes by itself. |
| `onOpenChange` | `(open: boolean) => void` | none | The note opens or closes, or wants to when you set `open`. |

## Two marks for your page

- `data-tooltip-keep` on the figure under a word. The seven drawn designs leave it free.
- `data-tooltip-edge` on a card. The notes in it stay between its left and right edge.

## Good to know

- The note finds its place by itself: above the word or beside it, to the right or to the left, below when there is no room above. In a small list that scrolls it goes over the edge of the list and is not cut off.
- The mouse has to stay for a moment, so nothing flickers when it only passes. It can go onto the note, for example to copy the words. Escape closes the note, and only one note is open at a time.
- On a touch screen a press on the word opens the note, and a press somewhere else closes it.
- A screen reader reads the note after the word. On a button the note is the name.
- Two-tone fills the place it stands in. Put the word and the figure in two cells beside each other, and they become the two halves of a row.
- Nothing on the page moves when a note opens.

## What it cannot do

- A note is only text. Links and buttons in it could not be reached with the keys.
- Two-tone cannot stand in the middle of a sentence, because it fills a line of its own.
- In a sentence the ground of an open word covers a few pixels of the word before it.
- A very long note gets high. Keep it to one or two sentences.
