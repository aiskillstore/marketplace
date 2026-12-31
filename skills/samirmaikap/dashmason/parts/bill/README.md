# Bill

In this project: Soft, Sheet, Two-tone and Nest. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/bill

Four designs for the lines of an order, a stay or an invoice, with their total: you change how many and the price, take lines out and add new ones. All of them take the same props, so you change the design by changing one import.

- `BillNest`: the lines lie in the subtotal, the subtotal lies in what comes on top, and all of it lies in the total. The discount is a corner cut out of all three.
- `BillSoft`: soft blocks. The further a line is filled, the more it adds to the bill.
- `BillSheet`: one sheet. The bar beside each price shows what costs the most.
- `BillTwoTone`: the money of each line in its own block, filled as far as it counts.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { BillSoft } from './bill/soft';

<BillSoft
  title="Order #4827"
  note="Aiko Tanaka"
  defaultValue={{
    items: [
      { id: 'mug', name: 'Stoneware mug, oat', quantity: 2, price: 24 },
      { id: 'runner', name: 'Linen table runner, 180 cm', quantity: 1, price: 68 },
      { id: 'board', name: 'Walnut serving board', quantity: 1, price: 159 },
    ],
  }}
  catalog={[{ id: 'candle', name: 'Beeswax candle', quantity: 1, price: 18 }]}
  discount={{ code: 'WINTER10', rate: 0.1 }}
  shipping={12}
  taxRate={0.2}
  onChange={(bill, sums) => save(bill, sums.total)}
/>;
```

Your own colour: set `--ui-brand` on `<html>`, or on any element that also has `data-theme`. Dark: `data-theme="dark"`.

What each design needs beside `theme.css`:

| Design | Files |
| --- | --- |
| Nest | `<design>.tsx`, `<design>.css`, `card.tsx`, `card.css`, `data.ts`, `geometry.ts`, `hooks.ts`, `layout.ts`, `use-bill.ts` |
| Soft, Sheet, Two-tone | `<design>.tsx`, `<design>.css`, `everyday.tsx`, `everyday.css`, `everyday-line.tsx`, `everyday-add.tsx`, `everyday-icon.tsx`, `data.ts`, `hooks.ts`, `use-bill.ts` |

The narrowest card is 720 px for all of them. The files that begin with `demo` or `check` are not needed in your project.

## Props

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `title` | `string` | required | The heading, such as "Order #4827". |
| `note` | `string` | none | Whose bill it is. |
| `value` | `BillValue` | none | The lines, and whether the discount counts. With it you steer the bill from outside. |
| `defaultValue` | `BillValue` | no lines | What is on the bill at the beginning. |
| `onChange` | `(value: BillValue, sums: Sums) => void` | none | Is told the new lines and what they add up to, with every letter typed. |
| `catalog` | `BillItem[]` | none | What can be added. |
| `discount` | `{ code, rate }` | none | `rate` is a share: `0.1` takes ten percent off the lines. |
| `shipping` | `number` | none | Comes on top as soon as there is a line. It is not taxed. |
| `taxRate` | `number` | none | A share of the lines after the discount: `0.2` for twenty percent. |
| `paid` | `number` | `0` | What was paid already. Then the bill says what is left, or what is to be given back. |
| `disabled` | `boolean` | `false` | The bill is paid and closed: the same design, but nothing can be changed. |
| `selected` | `string \| null` | none | The `id` of the line that is being changed. With it you steer that from outside. |
| `defaultSelected` | `string \| null` | `null` | The line that is open at the beginning. |
| `onSelect` | `(selected: string \| null) => void` | none | Is told which line is being changed. |
| `open` | `boolean` | none | `false` draws the small form. In Soft, Sheet and Two-tone it shows the first three lines. |
| `defaultOpen` | `boolean` | `true` | How it begins. Soft, Sheet and Two-tone begin small when there are more than four lines. |
| `onOpenChange` | `(open: boolean) => void` | none | Is told when somebody opens it or makes it small. |
| `currency` | `string` | `USD` | Three letters. |
| `locale` | `string` | `en-US` | The language and habits for numbers. |
| `labels` | `Partial<BillLabels>` | English | Every word the bill adds to yours. `defaultLabels` in `data.ts` lists them all. |

### `BillValue`

`items` are the lines. `hasDiscount` is `false` while the discount is switched off.

| Field of an item | Type | What it does |
| --- | --- | --- |
| `id` | `string` | Different for every line. |
| `name` | `string` | What it is. |
| `quantity` | `number` | How many. Halves are fine, as with hours. Below zero for something that was given back. |
| `price` | `number \| null` | The price of one. `null` while it is missing: the line says so, and the total becomes "Total so far". |

### `Sums`

`subtotal`, `discount`, `shipping`, `tax`, `total`, `paid`, `left` (still to pay) and `owed` (paid too much), all as numbers. They are counted in whole cents, so nothing is off by one.

## Good to know

- In the eight drawings you press a line to change it. With the keys: Enter opens it, up or plus is one more, down or minus one less, Delete takes it out, Escape closes it, Ctrl or Cmd and Z goes one step back.
- In Soft, Sheet and Two-tone every line is a field: up and down change the number, a typed 0 takes the line out, Escape puts back what stood there.
- What you type counts at once. "1,200.50", "24,5" and "$18" are all read.
- A line that was taken out can be put back, and nothing asks "Are you sure?".
- What does not fit goes together as "25 more". The dearest lines come first, and a line without a price always does. Press it to go on through them. Soft, Sheet and Two-tone scroll instead.
- What was paid already is a bar under the total in the eight drawings, and a line round the middle in Arc.
- A name that is cut short is whole when you point at it, and a screen reader always has all of it.
- In the eight drawings the discount is a place that is missing from the bill, and the place closes when the discount goes. Only in Stream it is a stream of its own that runs off.
- The bill is a client component and is drawn on the server too, at the size of a card of 1100 px.

## What it cannot do

- One tax rate, one discount for the whole bill, and one currency. A bill with two tax rates needs its own sums.
- It does not check the total on your server. Count it there again before you take money.
- It is no form field: read it through `onChange`.
- Up to 99,999,999 for one price or number.
- Not for a phone. Below 720 px it has no room for its words.
- No loading state. Show your own placeholder until the lines are there.
- It needs a browser with `light-dark()`, relative colours and container queries: Chrome 123, Safari 17.5, Firefox 128 or newer.
