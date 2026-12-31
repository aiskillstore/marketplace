# Empty screen

In this project: Soft, Sheet, Two-tone and Nest. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/empty

Four designs for a list that has nothing to show: nothing archived yet, a filter in the way, a word that is not found, a new shop. They say why it is empty, and what you will see when you press the button. All take the same props, so you change the design by changing one import.

Nine are built round what the button brings back:

- `EmptyNest`: a box in a box. The one you look in is empty, the one round it is not.

Three are for every day:

- `EmptySoft`: a soft block with a large 0, the reason and the button.
- `EmptySheet`: an empty sheet, and one coloured line across it that says what to do.
- `EmptyTwoTone`: why it is empty on one side, joined to a block with the large number you will see and the button.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once. Put your list inside. It shows as long as it has entries, and the empty screen takes its place when it has none.

```tsx
import { EmptySoft } from './empty/soft';

<EmptySoft
  title="Orders"
  filters={<YourFilters />}
  steps={[{ label: 'All orders', count: 142 }, { label: 'Tanaka', count: 1 }, { label: 'Unfulfilled', count: orders.length }]}
  unit={{ one: 'order', other: 'orders' }}
  message="No order matches"
  hint="Tanaka has 1 order. It is packed, not unfulfilled."
  action="Take off Unfulfilled"
  onAction={() => setUnfulfilled(false)}
>
  <YourList orders={orders} />
</EmptySoft>;
```

`steps` go from everything down to your list. The last one counts your list: 0 means empty. The one before it is what the button brings back, here 1 order. So the button should take away the last step only, and leave the rest of the search as it is.

Your own colour: set `--ui-brand` on `<html>`, or on any element that also has `data-theme`. Dark: `data-theme="dark"`.

What each design needs beside `theme.css`:

| Design | Files |
| --- | --- |
| Sunrise, Bowls, Nest, Room | its own `.tsx` and `.css`, `scene.tsx`, `scene.css`, `frame.tsx`, `frame.css`, `shared.ts` |
| Soft, Sheet, Two-tone | its own `.tsx` and `.css`, `everyday.tsx`, `everyday.css`, `frame.tsx`, `frame.css`, `shared.ts` |

## Four reasons to be empty

- **Nothing here yet.** `steps`: all orders 142, Archived 0. The button goes to all orders.
- **A filter in the way.** `steps`: all orders 142, Tanaka 1, Unfulfilled 0. The button takes off the filter.
- **A word that is not found.** `steps`: all orders 142, Tenaka 0. The button clears the search.
- **A new shop.** Nothing can come back, so the step before counts something else and says so: `{ label: 'Products', count: 3, unit: { one: 'product', other: 'products' } }`, with `labels={{ shows: '{count} for sale' }}`. With `link` the button copies the address of the shop.

## Props

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `steps` | `EmptyStep[]` | required | From everything down to your list: `{ label, count, unit? }`. |
| `message` | `string` | required | What is empty, such as "No order matches". |
| `action` | `string` | required | The words on the button. |
| `onAction` | `() => void` | none | Runs when the button is pressed. |
| `hint` | `string` | none | Why it is empty, in one sentence. |
| `children` | `ReactNode` | none | Your list. While it is empty it is hidden, not removed, so it keeps its state. |
| `unit` | `{ one, other }` | entry, entries | What the steps count. A language with more forms adds them, such as `few`. |
| `title` | `string` | none | The heading of the card. Without it there is no card, only the empty screen, to stand in a card of yours. |
| `note` | `string` | none | Words at the top right. |
| `filters` | `ReactNode` | none | Your tabs, search or filters. Under the title, and beside it in Soft, Sheet and Two-tone. |
| `link` | `string` | none | A link for the button to copy. Soft, Sheet and Two-tone show it. |
| `first` | `{ label, note }` | none | The first entry the button brings back. For Pocket. |
| `goal` | `RefObject<HTMLElement>` | none | The thing on your page that the button changes, such as the filter. For Lead. |
| `icon` | `ReactNode` | an arrow, or with `link` the sign for copying | The icon on the button. For Soft, Sheet and Two-tone. It takes its colour from `currentColor`; draw it with a stroke 2 wide in a 24 box. |
| `locale` | `string` | `en-US` | How numbers are written, and which form of `unit` fits. |
| `labels` | `Partial<EmptyLabels>` | English | The words it writes itself, see below. |

A design leaves out what it does not draw, so you can hand in everything and change the design later.

## Words

`labels` replaces any of these. The words in brackets are filled in for you. `{count}` is a number with its unit, such as "142 orders", and in `more` the number alone.

```ts
{ shows: 'Shows {count}', more: '{note}, and {count} more', only: '{note}, the only one', soFar: '{step} so far',
  copied: 'Link copied', marked: 'Link marked', notCopied: 'Not copied', notCopiedHint: 'It could not be copied. The link is {link}' }
```

## Lead and your filter

Lead draws a tie from the button up to your filter, and lies under it. It needs two things from you: the filter stands in `filters`, and `goal` is a ref to it. While they are tied, Lead sets `data-empty-goal` on your element and gives it the dark ink that goes with the colour behind it. Without a `goal` the button stands on its ground alone.

## Keys and screen readers

The button works with Enter and Space. When the list is back, the cursor goes on to the list, whose name is the number of entries, such as "142 orders". Typing in your search never loses the cursor.

A screen reader is told what happened 0.7 seconds after the last change, so a word you type is told once and not letter by letter. The reason always comes before the button, also where the button is drawn above it.

If the browser does not allow copying, the link on your page is marked to be copied by hand: the one the design shows, or the one in `goal`. Without either, a screen reader hears it and the button says "Not copied".

The empty screen fades in once, when your list has just turned empty, and not for somebody who asked for less movement.

## What it cannot do

- It does not filter or search. Your page does, and tells it the numbers.
- The place is at least 300 px high, in Soft, Sheet and Two-tone 358 px. Give your list the same height, and nothing below it moves.
- Below 340 px the longest words get tight. Below 540 px of room Sunrise, Bowls, Room and the other drawn designs are smaller and stand differently.
- Bowls draws 400 marks at most. The words always say the true number. With one entry it shows one mark.
- Stream has room for four steps, and for three in a narrow card. A longer name of a step is cut with an ellipsis.
- In Sunrise and Two-tone a long number gets smaller. Twelve digits are too many. In a narrow place Sunrise leaves the words beside the button to a screen reader, as the number says it.
- Sheet lies over both edges of its place by 13 px, so a card of yours needs that much padding.
- No text from right to left.
