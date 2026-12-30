# Many figures

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/stat-many

How everything stands, at one look: three to about thirty figures in one card, and one of them has the word. It stands large and says more. Three designs with the same props, so you swap one for another by changing the import.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { StatManySoft } from './stat-many/soft';

<StatManySoft
  label="Today"
  items={[
    { label: 'Revenue', value: 18420.5, format: 'money', digits: 2, change: 6.2 },
    { label: 'Orders', value: 142, change: 8.4 },
    { label: 'Low stock', value: 4, trend: 'worse', goodWhen: 'down' },
    { label: 'Returns', value: 2.1, format: 'percent', digits: 1, trend: 'better' },
  ]}
  labels={{ up: 'Up {change} on yesterday', better: 'Better than yesterday' }}
/>
```

The first figure matters most. It has the word until somebody presses another one, and it has it again when that one is pressed once more. In Cells it also has the largest cell.

Set `--ui-brand` on the same element as `data-theme`, or on `:root`, and every colour follows. Coral means one thing only: worse than before.

## The designs and their files

Every design needs `shared.tsx`, `shared.css`, `data.ts`, `geometry.ts`, `paint.ts` and `words.ts`, and these:

| Design | Import | Files | What you see first |
| --- | --- | --- | --- |
| Soft | `StatManySoft` | `soft.tsx`, `soft.css`, `everyday.tsx`, `everyday.css`, `icons.tsx` | Every figure on a soft tile, one of them large in front. |
| Sheet | `StatManySheet` | `sheet.tsx`, `sheet.css`, `everyday.tsx`, `everyday.css`, `icons.tsx` | All figures on one sheet. The one you press comes forward in light blue. |
| Two-tone | `StatManyTwoTone` | `two-tone.tsx`, `two-tone.css`, `everyday.tsx`, `everyday.css`, `icons.tsx` | An icon in a block of colour, joined to its figure. |

## Props

| Prop | What it is | Without it |
| --- | --- | --- |
| `items` | The figures, the most important one first. | required |
| `label` | The name of the card for a screen reader. | `'Key figures'` |
| `locale` | How numbers are written, such as `'de-DE'`. | `'en-US'` |
| `currency` | Three letters, such as `'EUR'`. Only for money. | `'USD'` |
| `labels` | Your own words, any of: `up` (`'Up {change}'`), `down` (`'Down {change}'`), `better` (`'Better than before'`), `same` (`'Same as before'`), `worse` (`'Worse than before'`), `empty` (`'Nothing yet'`), `none` (`'No figures yet'`). | English |
| `selected` | The place of the figure that has the word, counted from 0. | the card remembers it by itself |
| `defaultSelected` | The one that has it at first. | `0` |
| `onSelect` | Told the place when another figure gets the word. | |

A figure is:

| Field | What it is | Without it |
| --- | --- | --- |
| `label` | Its name. Two words fit best. | required |
| `value` | The number, or `null` when there is none yet. | required |
| `format` | `'number'`, `'money'` or `'percent'`. A per cent is handed in as you say it, `2.1` for 2.1%. | `'number'` |
| `digits` | Digits after the point. | what the currency uses, one for per cent, at most two for numbers |
| `change` | The change against before in per cent, such as `-2`. | no change is named |
| `goodWhen` | `'up'`, or `'down'` for figures that should be small, such as returns. | `'up'` |
| `trend` | `'better'`, `'same'` or `'worse'`, when you give no `change`. | read from `change` and `goodWhen` |
| `changeText` | A line of your own instead of the words for the change, such as `'142 of 6,840 bought'`. | |
| `icon` | Soft, Sheet and Two-tone: an icon for it. It takes its colour from `currentColor`. | small columns |
| `emptyText` | What stands under a figure that is `null`. | `labels.empty` |

All figures together take one press of Tab, the arrow keys walk through them, Home and End go to the first and the last, Escape gives the word back to the first. A screen reader hears the name, the number and the change of every figure, and that it is worse than before where only the colour says so.

Nothing moves until somebody presses. Then the shapes glide for less than half a second, and for somebody who wants less motion they are there at once.

## What it cannot do

- Say how large a figure is by its area. Size means importance, because figures of different kinds have no common scale.
- Load by itself. It shows what you hand over, and has no states for loading or an error.
- Open a figure. `onSelect` tells you which one was pressed, the rest is yours.
- More than about thirty figures in Cells, Braid and Lens. They get smaller and the card gets higher. For more take Soft, Sheet or Two-tone.
- Very long names. In Cells, Braid and Lens a name goes on two lines, then its number gets smaller and the card higher, and at last the name ends in three dots.
- Boxes narrower than 340 pixels.
- Cells, Braid and Lens work out where every shape lies before they can draw. That took about 20 milliseconds for ten figures with short names, and up to 0.3 seconds for thirty-one or for long names. If you render on the server for many visitors at once, keep that in mind.
- The server does not know how wide the card will be and draws it for 1,040 pixels. In a narrower box it is laid out once more in the browser. While somebody drags the window, the drawing is only scaled, and laid out again when the window rests.
- Text from right to left was not tried.
- Old browsers. It needs `light-dark()`, container queries, `:has()` and relative colours. Tested in Chrome on Linux. Not tested in Safari and Firefox.
