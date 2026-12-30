# List

In this project: Soft, Sheet, Two-tone and Nest. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/list

Four designs for a list of things that need somebody: orders, requests, tickets. A press on an entry opens it, and what it needs is a button. All take the same props, so you change the design by changing one import.

- `ListSoft`: soft rows. The open one is white with an edge, and its amount is large.
- `ListSheet`: one sheet with thin lines. The open one lies on top of it.
- `ListTwoTone`: the money in a block of colour. When it opens, the block grows with every item.
- `ListNest`: what needs you lies in one case, and what is done becomes part of the case.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { ListSoft } from './list/soft';

<ListSoft
  title="New orders"
  items={[
    { id: '#4829', name: 'Lena Fischer', amount: 86, time: '4 min ago', action: 'Pack 2 items', result: 'Packed' },
    { id: '#4825', name: 'Priya Raman', amount: 42, time: '1 h ago', action: 'Retry payment', result: 'Paid', problem: 'Payment failed' },
    { id: '#4824', name: 'Jonah Klein', amount: 118, time: '2 h ago', result: 'Shipped' },
  ]}
  onChange={(ids) => save(ids)}
/>;
```

An entry with an `action` needs somebody, one with a `problem` as well went wrong, and one without an `action` is done. A press on the button puts its id into `value`. The entry then says its `result`, has an "Undo", and the next one that needs somebody opens.

Your own colour: set `--ui-brand` on `<html>`, or on any element that also carries `data-theme`. Dark: `data-theme="dark"`.

What each design needs beside `theme.css`:

| Design | Files |
| --- | --- |
| Soft | `soft.tsx`, `soft.css`, `everyday.tsx`, `everyday.css`, `shared.tsx` |
| Sheet | `sheet.tsx`, `sheet.css`, `everyday.tsx`, `everyday.css`, `shared.tsx` |
| Two-tone | `two-tone.tsx`, `two-tone.css`, `everyday.tsx`, `everyday.css`, `shared.tsx` |
| Nest | `nest.tsx`, `nest.css`, and the drawn files |

The drawn files are `drawn.tsx`, `drawn.css`, `shapes.ts` and `shared.tsx`. The files that begin with `demo` or `check` are not needed in your project.

## Props

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `title` | `string` | required | The heading. |
| `items` | `ListItem[]` | required | The entries, the newest first. |
| `value` | `string[]` | none | The ids of the entries that were dealt with here, when your page keeps them. Those have an "Undo". |
| `defaultValue` | `string[]` | `[]` | The same at the start, when the list keeps them by itself. |
| `onChange` | `(ids) => void` | none | Runs after a press on the button of an entry or on "Undo". |
| `open` | `string \| null` | none | The id of the open entry, when your page keeps it. |
| `defaultOpen` | `string \| null` | `null` | The open entry at the start. |
| `onOpenChange` | `(id) => void` | none | Runs when another entry opens, and with `null` when none is open. |
| `label` | `string` | the title | The name of the list for a screen reader. |
| `locale` | `string` | `en-US` | The habits for numbers and money. |
| `currency` | `string` | `USD` | The currency of every amount. |
| `labels` | `Partial<Labels>` | English | Every word that the list adds to yours. |

A `ListItem` has:

| Field | Type | What it is |
| --- | --- | --- |
| `id` | `string` | Tells entries apart, and people read it: "#4829". |
| `name` | `string` | Who or what it is. |
| `amount` | `number \| string` | A number is money. A text stays as it is, such as "3 nights". |
| `time` | `string` | When it came in, in your words. |
| `action` | `string` | What somebody has to do, and the words on the button: "Confirm the time", not "Has confirmed". Soft, Sheet and Two-tone also print it under the name. |
| `result` | `string` | What it says once that is done. Default: "Done". |
| `problem` | `string` | What went wrong. Soft, Sheet and Two-tone show it with colour and a sign and tell it to a screen reader, so put what everybody has to read into `time` or `facts`. The others print it. |
| `facts` | `string[]` | Said when it is open, such as "2 items" and "Austin, TX". In Desk and Shelf the first one is large when there are no `parts`. Not in Folders, Waves, Nest, Zip and Point. |
| `parts` | `{ name, count, price }[]` | What is in it. `price` is for one, and the list prints it times `count`. Mosaic, Desk and Shelf show three lines at most: with more than three, two and "+4". Not in Folders, Waves, Nest, Zip and Point. |

## Words

`labels` takes `left(count, printed)`, `allDone`, `empty`, `emptyHint`, `needs`, `done`, `undo`, `undone`, `of(action, name)`, `about(item)`, `more(count)`, `waiting(count)`, `arrived(name, amount)` and `choose`. The English ones are in `shared.tsx`. "4 orders to pack" is `left: (n, printed) => (n === 1 ? '1 order to pack' : `${printed} orders to pack`)`.

## New entries

Hand in a longer `items`. In the eight drawn designs an entry above the others waits as "1 new" while one is open, or while the mouse or the focus is in the list, so nothing moves under a hand. A press lets it in. Soft, Sheet and Two-tone have no such button and take it in at once. A screen reader hears of it in all designs.

## Keyboard

Tab goes to the list, then to the button of the open entry. The arrow keys, Home and End go through the entries, in Mosaic and Shelf also left and right. Enter opens, and Escape closes. In the eight drawn designs Enter goes on to the button, and the right arrow does so in Desk, Folders, Waves, Nest, Zip and Point.

## What fits

340 px and more. Desk needs 470 px for its panel. On less it shows the entries one under the other. A long name goes on in the next line. A long button ends with "…" and shows itself whole under the pointer, and in Mosaic and Shelf a long `time` or `result` of the open entry does the same. When the entries find no room beside each other in Shelf, they stand on several shelves. In a card of 360 px or less Mosaic shows the `time` of the open entry only, and Desk and Shelf do so at any width; a screen reader hears it in all. Twenty entries were tested. For more than about thirty take pages.

## What it can not do

- It does not load, sort or save. It tells you what was dealt with.
- An entry has one action. A second one belongs on the page of the entry.
- A press counts at once. If your server says no, take the id out of `value` and give the entry a `problem`.
- It does not count the minutes in `time`.
- The shapes need JavaScript to measure the rows. Until then, and on the server, the rows are plain blocks in the same colours. Mosaic, Desk and Shelf show them one under the other until then.
- No layout for languages that run from right to left.
- It needs a browser from the second half of 2024 or later, because of `light-dark()`. In Safari and Firefox the shapes may jump instead of glide.
- Tested on Linux in Chrome, in Firefox and in WebKit, the engine of Safari. Not tested in Safari itself. React 18 was not tested.
