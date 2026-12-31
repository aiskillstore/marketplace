# Popup

In this project: Soft, Sheet, Two-tone and Nest. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/popup

Four designs for one step in the middle of a page: refund an order, add something to a booking, cancel a plan. All take the same props, so you change the design by changing one import.

Eight are drawn as one piece with the row they come from:

- `PopupNest`: the row opens up into a case, and what you do with it lies inside.

Three stand in the middle of the window over a darker page, and work down to 360 px:

- `PopupSoft`: soft blocks with a round tick for everything that is picked.
- `PopupSheet`: the items on one sheet, and the main button comes forward over both edges.
- `PopupTwoTone`: the title in a deep block, joined to what you fill in.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { useRef, useState } from 'react';
import { PopupSoft } from './popup/soft';

const row = useRef<HTMLTableRowElement>(null);
const [open, setOpen] = useState(false);

<PopupSoft
  title="Refund #4827"
  entry={{ name: 'Aiko Tanaka', total: 312.4 }}
  items={[{ id: 'mug', label: 'Stoneware mug', count: 2, value: 48 }, { id: 'runner', label: 'Linen table runner', value: 68 }]}
  choices={['Damaged', 'Wrong item', 'Not needed']}
  labels={{ submit: 'Refund {amount}' }}
  onSubmit={({ items, choice, amount }) => refund('4827', items, choice, amount)}
  row={row}
  open={open}
  onOpenChange={setOpen}
/>;
```

`refund` returns a promise. While it runs the popup says that it is sending, and after it "Sent" or "Not sent" with a button to try again.

One popup for many rows: give it `key={order.id}`, so that each order begins with an empty popup.

Your own colour: set `--ui-brand` on `<html>`, or on any element that also has `data-theme`. Dark: `data-theme="dark"`.

What each design needs beside `theme.css`:

| Design | Files |
| --- | --- |
| Nest | its own `.tsx` and `.css`, `joined.tsx`, `joined.css`, `outline.ts`, `shared.ts` |
| Soft, Sheet, Two-tone | its own `.tsx` and `.css`, `everyday.tsx`, `everyday.css`, `shared.ts` |

## Three forms

- **Popup**: with `items`. Pick one or more, and one of the `choices` if you like.
- **Side panel**: the same with `panel`, at the right edge of the window and as high as the window.
- **Short question**: without `items`. `children` says what will happen, and the focus is on the safe button.

## Props

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `title` | `string` | required | What this is about, such as "Refund #4827". |
| `entry` | `{ number?, name, total? }` | required | The entry it belongs to. `number` is for a title that does not say it. |
| `items` | `PopupItem[]` | none | Things to pick from. Without them the popup is a short question. |
| `selected`, `defaultSelected` | `string[]` | nothing | The ids of the picked items. |
| `onSelect` | `(ids) => void` | none | Runs after every pick. |
| `choices` | `string[]` | none | One of these can be chosen as well, such as a reason. |
| `value`, `defaultValue` | `string \| null` | `null` | The choice. |
| `onChange` | `(choice) => void` | none | Runs when a choice is made. |
| `children` | `ReactNode` | none | The text of a short question. |
| `hint` | `string` | none | What to know before pressing the main button. |
| `onSubmit` | `({ items, choice, amount }) => unknown` | none | Runs when the main button is pressed. Return a promise, and the popup follows it. |
| `status` | `'ready' \| 'sending' \| 'sent' \| 'failed'` | follows `onSubmit` | How far the sending is, when your page keeps it. |
| `open`, `defaultOpen` | `boolean` | `false` | Whether it is open. |
| `onOpenChange` | `(open) => void` | none | Runs when it opens or closes. |
| `panel` | `boolean` | `false` | A side panel in place of a popup. |
| `row` | `RefObject<HTMLElement>` | none | The row it comes from. Any element works, a `<tr>` too. For the first eight. |
| `page` | `RefObject<HTMLElement>` | the parent of the popup | The part of the page that goes quiet. For the first eight. |
| `icon`, `keepIcon` | `ReactNode` | none | Icons for the two buttons, for the last three. They take their colour from `currentColor`. |
| `locale` | `string` | `en-US` | The language and habits for amounts. |
| `currency` | `string` | `USD` | The currency of all amounts. |
| `labels` | `Partial<PopupLabels>` | English | The words the popup writes itself, see below. |

`selected`, `value`, `status` and `open` work both ways: leave them out and the popup keeps them itself, or hand them in and answer the matching `on…`.

One item is `{ id, label, count?, value? }`. `value` is the amount it adds. Without any amounts the popup writes none.

## Words

`labels` replaces any of these. `{amount}`, `{count}`, `{name}` and `{total}` are filled in for you.

```ts
{ items: 'Items', choices: 'Reason', optional: 'optional', count: 'qty {count}', entry: '{name}, {total}',
  nothing: 'Pick an item first', submit: 'Confirm {amount}', keep: 'Go back',
  sending: 'Sending {amount}', sendingHint: 'You can close this. It goes on without you.',
  sent: 'Sent', sentHint: '', failed: 'Not sent', failedHint: 'Nothing has changed. What you picked is still here.',
  again: 'Try again', close: 'Close', keepGoing: 'Keep going', leave: 'Leave',
  leaveHint: 'Leave without sending? What you picked will be lost.',
  more: '{count} more below', end: 'That is all', nonePicked: 'Nothing picked', page: 'Back' }
```

## Keys

It is a real `<dialog>`: Tab stays inside, the page behind cannot be reached, and the focus goes back to where it came from. Space picks, Enter presses. Escape, Close and a press on the page all leave. In the first eight, leaving with something picked asks first. In the last three the picks are kept until the next time.

A double click sends once, and for 0.6 seconds after every change the buttons do nothing, so that nobody presses a button that was not there a moment ago.

## What it cannot do

- One list of items and one choice. It is not a frame for any form you like.
- No amounts to type and no number of pieces per item.
- The first eight need a window of about 480 px or more. On a phone use one of the last three.
- The first eight are drawn in SVG with corners of their own. They follow your colours and your font, and not `--ui-radius`.
- The first eight turn the words of the page grey and hide those that the popup would cut in half. That is done with `color`, so pictures and icons with a colour of their own stay as they are.
- No text from right to left.
