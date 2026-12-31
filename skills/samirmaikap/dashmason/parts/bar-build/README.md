# How a total is built

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/bar-build

One total and the lines it comes from: an order, a hotel bill, an invoice, a team. Three designs with the same props, so you swap one for another by changing the import.

## Use it

```tsx
import '../theme.css';
import { BuildSoft } from './soft';

<BuildSoft
  title="Order #4827"
  format="money" currency="USD" locale="en-US"
  lines={[
    { label: 'Subtotal', value: 275 },
    { label: 'Discount WINTER10', value: -27.5 },
    { label: 'Shipping', value: 12 },
    { label: 'Tax', value: 52.9 },
  ]}
/>
```

Copy the files of the design you want, and with every design `shared.tsx`, `shared.css` and `data.ts`:

| Design | What it is | Its files |
| --- | --- | --- |
| `BuildSoft` | Columns that step up and down to the total, over the list. | `soft.*`, `everyday.*` |
| `BuildSheet` | A bill with a thin bar in every line, from where the sum was to where it is. | `sheet.*`, `everyday.*` |
| `BuildTwoTone` | Every line in its own colour, joined to the step it makes. | `two-tone.*`, `everyday.*`, `measure.ts` |

`name.*` is a `.tsx` and a `.css`. Take the icons from a package of your choice.

The card is as wide as the box you put it in, from 340 px up. Twin is always 600 px high, and a little more when a line has no room in the drawing. Set `--ui-brand` on the same element as `data-theme`, or on `:root`, and every colour follows.

## Props

| Prop | What it is | Without it |
| --- | --- | --- |
| `title` | What is added up, such as `"Order #4827"`. Also part of the name of the card for screen readers. | required |
| `lines` | The lines: `{ label, value, icon? }`. The first is where the sum begins, the others change it: below zero takes something off. Every line needs a different `label`. Only Soft, Sheet and Two-tone show the icon. | required |
| `format` | `'money'` or `'number'`. | `'number'` |
| `currency` | Three letters, such as `'EUR'`. Only for money. | `'USD'` |
| `locale` | How numbers are written, such as `'de-DE'`. | `'en-US'` |
| `selected` | The `label` of the line that stays pressed, or `null`. Then you decide, and `onSelect` tells you what was pressed. | the card keeps it by itself |
| `defaultSelected` | The line that is pressed at the beginning. | none |
| `onSelect` | A line was pressed: its `label`, or `null` for the way back to the total. | |
| `labels` | Your own words, see below. | English |

You do not pass the total. The card adds the lines up, so the drawing and the figure always say the same. If your total comes from a server, check that it is the sum of its lines.

`labels` takes any of these: `total` for the word over the figure (`'Total'`), `after` for the word when a line is pressed (`'After {label}'`), `spoken` for what a screen reader says (`'{label}, {amount}, then {sum}'`).

A press on a line, in the drawing or on its name, shows the sum up to there, and the lines after it turn pale. A second press or Escape goes back. In Soft, Sheet and Two-tone pointing at a line is enough to see it. Tab goes from line to line, the arrow keys, Home and End too. Screen readers hear every line with its amount and the sum after it.

## What it cannot do

- Twin puts all that comes off before all that comes on top, whatever your order is. The sum after a line follows the drawing. Soft, Sheet and Two-tone keep your order.
- In Twin a line has its words in the drawing only if its piece is 18 px high, which is about 4% of the larger half. Smaller ones stand under the drawing with a dot. A line under about 0.2% is hardly to be seen.
- Twin with a single line gives nothing to compare: both halves are as high.
- Twin has no place for less than zero. If more comes off than there was, or the first line is below zero, the pieces share the height there is, and only the figure tells how far it is below.
- Many lines. Twin has three shades for each side and begins again after them, Soft, Sheet and Two-tone have two. From about ten lines the columns of Soft are thin.
- Very long amounts are written short in Twin (`$385.7M`) and, from 14 letters on, in the lines of the other three. Their total is always written in full.
- A long name beside the figure ends in dots in Soft, Sheet and Two-tone. In the list it stands whole.
- The smallest step stays 6 px long in Soft and 4 px in Sheet and Two-tone, so it can be seen.
- Two lines with the same name. Links, loading or error states.
- Old browsers. It needs `light-dark()`, `color-mix()`, colours with `from`, `:has()` and container queries. Tested in Chrome on Linux. Not tested in Firefox or Safari.
