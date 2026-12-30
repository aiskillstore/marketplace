# Slider

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/slider

From one amount to another, and how many orders, rooms or customers lie between them. Three designs with the same props, so you swap one for another by changing the import.

## Use it

```tsx
import '../theme.css';
import { SliderSoft } from './soft';

<SliderSoft
  title="Order total" currency="USD" labels={{ things: 'orders' }}
  items={orders.map((order) => ({ label: order.number, value: order.total }))}
  defaultValue={[60, 320]}
  onShow={() => openList(range)} onChange={setRange}
/>
```

The card is as wide as the box you put it in, from 300 px up. Set `--ui-brand` on the same element as `data-theme`, or on `:root`, and every colour follows.

## The designs and their files

Every design needs `shared.tsx`, `shared.css` and `data.ts`, and these:

| Design | Import | Files |
| --- | --- | --- |
| Soft | `SliderSoft` | `soft.tsx`, `soft.css`, `everyday.tsx`, `everyday.css` |
| Sheet | `SliderSheet` | `sheet.tsx`, `sheet.css`, `everyday.tsx`, `everyday.css` |
| Two-tone | `SliderTwoTone` | `two-tone.tsx`, `two-tone.css`, `everyday.tsx`, `everyday.css` |

## Props

| Prop | What it is | Without it |
| --- | --- | --- |
| `title` | The heading, such as `"Order total"`. | required |
| `items` | What there is to choose from: `{ label, value }`, each with its amount. The slider goes from the smallest amount to the largest. | required |
| `defaultValue` | Where it stands at first: `[60, 320]` for two handles, `320` for one, "Up to". | two handles, at both ends |
| `value`, `onChange` | The same, steered by you. `onChange` gets a pair or one number, on every move. | the slider keeps it |
| `onShow` | Called by the button "Show orders". | the button only sends its form |
| `name` | The name in a form. Two handles give two amounts under this name, the smaller one first: `new FormData(form).getAll('total')`. | not in the form |
| `disabled` | Switches it off. With no items it is off by itself. | on |
| `currency` | Such as `'USD'`. | plain numbers |
| `locale` | How amounts are written and read, such as `'de-DE'`. | `'en-US'` |
| `icon` | Stands on the button of Soft, Sheet and Two-tone. Any icon that takes its colour from `currentColor`. | no icon |
| `labels` | Your own words, any of: `things` (what the items are, in the plural), `from`, `to`, `upTo`, `range` (`'{from} to {to}'`), `of` (`'of {total} {things}'`), `none`, `noneHere` (`'{things} here'`), `clear`, `show` (`'Show {things}'`). | English, and "items" |

Pull a handle, press on the bar, use the keys (arrows for one step, Page Up and Page Down for 25, Home and End), or type an amount. One step is about a hundredth of the way or less: $1 between $35 and $604.90. Rainbow goes from item to item instead.

An amount typed beyond the other handle takes that one along. "60,5" and "60.5" are the same, letters change nothing, and Escape brings the old amount back.

The two buttons do this: "Clear" goes back to everything. "Show orders" is the submit button of the form around it, if there is one, and is off while nothing is in.

## What it cannot do

- Load or filter a list. It says what was chosen, and your page shows the orders.
- Begin or end at another amount than the smallest and the largest item, or go in steps you choose.
- A scale that is not even, for example one that gives more room to small amounts.
- `required`: a slider always has an amount. It also does not turn grey when only a `<fieldset>` around it is off. Use `disabled`.
- Show every single item when there are a great many. The dots of Soft, Sheet and Two-tone get smaller and stop at the upper edge, Spread leaves its dots out where they do not fit, Hills draws about 60 hills, and in Rainbow one arch then stands for several items. The number is always exact.
- Text from right to left inside the drawing.
- Old browsers. It needs `light-dark()`, container queries, `:has()` and relative colours. Tested on Linux in Chrome, in Firefox and in WebKit, the engine of Safari. Not tested in Safari itself.
