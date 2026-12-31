# What it is made of

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/stat-made-of

One figure and the parts it comes from: revenue by channel, bookings by way, revenue by plan. Three designs with the same props, so you swap one for another by changing the import.

## Use it

```tsx
import '../theme.css';
import { MadeOfSoft } from './soft';

<MadeOfSoft
  title="Revenue today" change={6.2}
  format="money" currency="USD" locale="en-US"
  labels={{ up: 'Up {change} on yesterday', down: 'Down {change} on yesterday', same: 'Same as yesterday' }}
  items={[{ label: 'Online store', value: 7736.61, change: 14.4 }, { label: 'Wholesale', value: 4789.33, change: 2.3 }]}
/>
```

Copy the files of the design you want, and with every design `shared.tsx`, `shared.css` and `data.ts`:

| Design | What it is | Its files |
| --- | --- | --- |
| `MadeOfSoft` | One bar of soft blocks over the list. | `soft.*`, `everyday.*` |
| `MadeOfSheet` | Every line is filled as far as its share. | `sheet.*`, `everyday.*` |
| `MadeOfTwoTone` | Every name in its own colour, joined to a bar as long as its share. | `two-tone.*`, `everyday.*` |

`name.*` is a `.tsx` and a `.css`. Take the icons from a package of your choice.

The card is as wide as the box you put it in, from 340 px up. Set `--ui-brand` on the same element as `data-theme`, or on `:root`, and every colour follows.

## Props

| Prop | What it is | Without it |
| --- | --- | --- |
| `title` | What the figure is, such as `"Revenue today"`. Also part of the name of the card for screen readers. | required |
| `items` | The parts: `{ label, value, change?, icon? }`. Every part needs a different `label`. `change` is in percent. Only Soft, Sheet and Two-tone show the icon. | required |
| `change` | The change of the whole in percent. | left out |
| `format` | `'money'` or `'number'`. | `'number'` |
| `currency` | Three letters, such as `'EUR'`. Only for money. | `'USD'` |
| `locale` | How numbers are written, such as `'de-DE'`. | `'en-US'` |
| `selected` | The `label` of the part that stays pressed, or `null`. Then you decide, and `onSelect` tells you what was pressed. | the card keeps it by itself |
| `defaultSelected` | The part that is pressed at the beginning. | none |
| `onSelect` | A part was pressed: its `label`, or `null` for the way back to the whole. | |
| `labels` | Your own words, see below. | English |

`labels` takes any of these: `up`, `down` and `same` for a change (`'Up {change}'`, `'Down {change}'`, `'No change'`), `more` for the small parts together (`'{count} more'`), `each` for the line under their figure (`'Each {percent} or less'`), `all` for the whole in Soft, Sheet and Two-tone (`'All parts'`), `empty` for nothing to draw yet (`'Nothing yet'`).

A press on a part, in the drawing or on its name, puts its own amount in the place of the total. A second press or Escape goes back. In Soft, Sheet and Two-tone pointing at a part is enough to see it. Tab goes from part to part, the arrow keys, Home and End too. Screen readers hear every part with its share, its amount and its change.

## What it cannot do

- Shell, Sway and Wheel sort the parts by size. Soft, Sheet and Two-tone keep your order.
- Many parts. More than seven become six and "5 more". In Shell and Wheel two or more parts under 3.5% go together too, in Sway all that are narrower than 24 px. Pressing the group shows its sum, not its parts.
- Amounts below zero have no piece. They stand under the drawing or in the list, and the total counts them.
- A name without room in the drawing stands under it, with its share. On a card of 340 px this is often the smallest part.
- A title on Shell, Sway and Wheel stays in one line, and a long one ends in dots. On a card of 340 px Wheel has room for about 16 letters.
- Very long amounts are written short in Shell, Sway and Wheel (`$18.4K`). In the lines of Sheet and Two-tone that begins at 14 letters. Soft always writes them in full.
- Shares that add up to 100 after rounding. Each one is rounded by itself, so three equal parts say 33%.
- Shell rounds its corners, which takes up to one and a half points from a part. In Soft the smallest block stays 10 px wide.
- Two parts with the same name. Links, loading or error states.
- Old browsers. It needs `light-dark()`, `color-mix()`, colours with `from`, `:has()` and container queries. Tested in Chrome on Linux. Not tested in Firefox or Safari.
