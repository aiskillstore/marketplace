# Status label

In this project: Soft, Sheet, Two-tone and Nest. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/status

Four designs that say how far something is: its payment, and its way to the customer. All take the same props, so you change the design by changing one import.

- `StatusNest`: one order, one shape. The open part lies inside and grows until it fills it.
- `StatusSoft`: a soft label with a round sign.
- `StatusSheet`: a label with an outline and a clear sign. Done has a deep round sign.
- `StatusTwoTone`: the sign in a block of colour, joined to its word.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { StatusSoft } from './status/soft';
import { orderStates } from './status/order-states';

<StatusSoft
  {...orderStates}
  title="Orders"
  items={[
    { id: '#4829', name: 'Lena Fischer', amount: 86, payment: 'Paid', progress: 'Unfulfilled' },
    { id: '#4827', name: 'Aiko Tanaka', amount: 312.4, payment: 'Paid', progress: 'Packed' },
  ]}
  selected="#4827"
  action="Mark as shipped"
  onAction={(order) => ship(order.id)}
/>;
```

Only the two labels, for a page about one order: every design has them under its own name, here `StatusQuiltLabels`.

```tsx
<StatusQuiltLabels {...orderStates} item={{ payment: 'Paid', progress: 'Packed' }} />
```

Your own colour: set `--ui-brand` on `<html>`, or on any element that also has `data-theme`. Dark: `data-theme="dark"`.

What each design needs beside `theme.css`:

| Design | Files |
| --- | --- |
| Scenes | `scenes.tsx`, `scenes.css`, `table.tsx`, `table.css`, `shared.tsx`, `shared.css` |
| Nest | `nest.tsx`, `nest.css`, `table.tsx`, `table.css`, `shared.tsx`, `shared.css` |
| Soft | `soft.tsx`, `soft.css`, `everyday.tsx`, `shared.tsx`, `shared.css` |
| Sheet | `sheet.tsx`, `sheet.css`, `everyday.tsx`, `shared.tsx`, `shared.css` |
| Two-tone | `two-tone.tsx`, `two-tone.css`, `everyday.tsx`, `shared.tsx`, `shared.css` |

The states of an order are ready to use: `order-states.tsx` for the first eight, `everyday-states.tsx` for Soft, Sheet and Two-tone. The files that begin with `demo` or `check` are not needed in your project.

## Props of the list

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `title` | `string` | required | The name of the list. The first eight designs show the selected item as heading in its place, and then only read the title out. |
| `items` | `StatusItem[]` | required | The orders, bookings or customers, in order. |
| `payment` | `Kind` | required | The states of the first label, see below. |
| `progress` | `Kind` | required | The states of the second label. The order of the list is the way an item goes. |
| `selected` | `string` | none | The `id` of the item that has a line of its own, with its states and the button. |
| `action` | `string` | none | The words on the button. Without them, or without `selected`, there is no button. |
| `onAction` | `(item: StatusItem) => void` | none | Somebody pressed the button. |
| `note` | `string` | none | Soft, Sheet and Two-tone: words beside the title, such as "6 of 142". |
| `locale` | `string` | `en-US` | The language and habits for amounts. |
| `currency` | `string` | `USD` | The currency of the amounts. |
| `labels` | `Partial<Labels>` | English | The words that the designs write themselves, see below. |

The labels alone (`StatusQuiltLabels` and so on) take `payment`, `progress` and `item`.

## Props of one item

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `id` | `string` | required | Different in every item, such as "#4829". |
| `name` | `string` | required | The customer, guest or company. |
| `payment` | `string` | required | The name of one state of `payment`. |
| `progress` | `string` | required | The name of one state of `progress`. |
| `amount` | `number` | none | The first eight designs show it, and a dash when it is missing. |

## Your own states

A kind has a `title` and its `states`. Soft, Sheet and Two-tone read the title out before every label.

```tsx
const stay: Kind = {
  title: 'Stay',
  states: [
    { name: 'Booked', tone: 'open' },
    { name: 'Room ready', tone: 'now' },
    { name: 'Checked in', tone: 'now' },
    { name: 'Checked out', tone: 'done' },
    { name: 'Cancelled', tone: 'done', back: true },
  ],
};
```

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `name` | `string` | required | The word on the label. |
| `tone` | `'open' \| 'now' \| 'done' \| 'bad'` | required | It waits for you, it is under way, it is finished, or it went wrong. |
| `icon` | `ReactNode` | by tone | A sign of your own that takes its colour from `currentColor`. The first eight designs show no sign for a step that is only `open` or `now`, its word is enough. |
| `stopped` | `boolean` | `false` | It stands still at the step before it in the list. Route and Lanes draw a bar there. |
| `back` | `boolean` | `false` | It came back, and the way ends there. |

## Words

`labels` replaces any of these.

```ts
{ id: 'Order', name: 'Customer', amount: 'Total', empty: 'Nothing here yet',
  heading: (id) => `Order ${id}`,
  sentence: (id, state) => `Order ${id} is ${state.toLowerCase()}` }
```

## Good to know

- An item takes one line. When your words need more room than there is, the labels move below the name, first side by side and then one below the other. The list measures this itself, so longer words or another language are fine.
- The narrowest place is 320 px wide.
- A state that is not in your list is shown with its name, as `open` and at the first step. So a new state in your data is seen and nothing breaks.
- Colour never says something alone: every state has its word.
- When the `progress` of the selected item changes, a screen reader says the new state.
- `icon(path)` in `shared.tsx` makes a sign of 24 by 24 from the path of an SVG.
- The ring of Signet has a part for every step in your list, leaving out `stopped` and `back`. With more than four steps the first part stays a quarter, because the payment grows on there, and the others share the rest. The ring moves for 0.3 seconds when a state changes, and jumps for everybody who asked for less movement.

## What it cannot do

- It has no loading state, no sorting, no pages and no boxes to tick. Use a table for that and put the labels alone in its cells.
- You cannot select an item by pressing on it. `selected` comes from your page.
- Route and Lanes are made for three to five steps. With more, Lanes gets wide and Route has little room for its words.
- Every item has exactly two labels.
