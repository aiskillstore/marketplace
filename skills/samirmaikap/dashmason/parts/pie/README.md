# Pie chart

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/pie

What a whole is made of: sales by channel, rooms by booking way, revenue by plan. Three designs with the same props, so you swap one for another by changing the import.

## Use it

```tsx
import '../theme.css';
import { PieSoft } from './soft';

<PieSoft
  title="Sales by channel"
  period="Today"
  format="money" currency="USD" locale="en-US"
  items={[{ label: 'Online store', value: 7736.61, icon: <Bag /> }, { label: 'Wholesale', value: 4789.33 }]}
/>
```

Copy the files of the design you want, and with every design `shared.tsx`, `shared.css`, `data.ts` and `geometry.ts`:

| Design | What it is | Its files |
| --- | --- | --- |
| `PieSoft` | A round ring with the figure in the middle, every part a soft block. | `soft.*`, `everyday.*` |
| `PieSheet` | A full pie. The part you are on and its line come forward together. | `sheet.*`, `everyday.*` |
| `PieTwoTone` | The name of every part in its own colour, joined to its share. | `two-tone.*`, `everyday.*` |

`name.*` is a `.tsx` and a `.css`. Take the icons from a package of your choice.

The chart is as wide as the box you put it in, from 340 px up. The drawing of the fifteen shapes stops growing at 432 px. Set `--ui-brand` on the same element as `data-theme`, or on `:root`, and every colour follows.

## Props

| Prop | What it is | Without it |
| --- | --- | --- |
| `title` | The heading, also the name of the chart for screen readers. | required |
| `items` | The parts: `{ label, value, icon? }`, in the order they are drawn. Every part needs a different `label`. Only Soft, Sheet and Two-tone show the icon. | required |
| `period` | What the amounts belong to, such as `"Today"`. | left out |
| `format` | `'money'` or `'number'`. | `'number'` |
| `currency` | Three letters, such as `'EUR'`. Only for money. | `'USD'` |
| `locale` | How numbers are written, such as `'de-DE'`. | `'en-US'` |
| `selected` | The `label` of the part that stays chosen, or `null`. Then you decide, and `onSelect` tells you what was pressed. | the chart keeps it by itself |
| `defaultSelected` | The part that is chosen at the beginning. | none |
| `onSelect` | A part was pressed: its `label`, or `null` when the chosen one was pressed again. | |
| `labels` | Your own words: `all` for the whole, where `{count}` stands for the number of parts, and `empty` for nothing to draw yet. | `'all {count} parts'`, `'nothing yet'` |

Pointing at a part, in the drawing or in the list, shows its share, its name and its amount. A press keeps it, a second press lets go. Tab goes from part to part, the arrow keys, Home and End too. Screen readers hear every part with its share and its amount.

## What it cannot do

- Amounts below zero have no slice. The list writes them, and the total counts them.
- More than ten colours: the sixth to the tenth part wear the first five colours again, but paler. The eleventh begins again.
- Many small parts. A part under 1% is hardly to be seen, or not at all. The list always has it, as `<1%`. In Relay and Coil it is a dot, which is larger than its share.
- Shares that add up to 100 after rounding. Each one is rounded by itself, so three equal parts say 33%.
- Round corners and gaps take a little from every part, and most from small ones, in Soft, Sheet, Two-tone and Cushions.
- Two parts with the same name.
- Sums with more than about 13 digits in the ring of Soft and Two-tone.
- Cairn sorts its stones by size. All other designs keep your order.
- Seeds shows whole percents only.
- A slice inside a slice, links, loading or error states.
- Old browsers. It needs `light-dark()`, `color-mix()`, `:has()` and container queries. Tested on Linux in Chrome, in Firefox and in WebKit, the engine of Safari. Not tested in Safari itself.
