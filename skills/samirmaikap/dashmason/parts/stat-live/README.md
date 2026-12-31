# Right now

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/stat-live

What is going on this minute: orders, arrivals or new accounts of the last sixty minutes, and how many people are here. Three designs with the same props, so you swap one for another by changing the import.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { StatLiveSoft } from './stat-live/soft';

<StatLiveSoft
  title="Orders in the last hour"
  now={new Date().toISOString()}
  items={[
    { id: '4828', at: '2026-12-19T13:55:00Z' },
    { id: '4829', at: '2026-12-19T14:02:00Z', label: 'Lena Fischer', value: 86 },
  ]}
  people={214}
  format="money"
  labels={{ empty: 'No orders yet', several: '{n} orders' }}
/>
```

The card counts by itself what came in during the last sixty minutes, and goes on by itself: at every full minute it takes one step. When something new comes in, hand over the longer list. Make `now` once, where you load the list, and not again at every rendering: on the server and in the browser it has to be the same text.

Set `--ui-brand` on the same element as `data-theme`, or on `:root`, and every colour follows.

## The designs and their files

Every design needs `shared.tsx`, `shared.css` and `data.ts`, and these:

| Design | Import | Files | What you see first |
| --- | --- | --- | --- |
| Soft | `StatLiveSoft` | `soft.tsx`, `soft.css`, `everyday.tsx`, `everyday.css`, `icons.tsx` | A column for every order at its minute, on a soft block. |
| Sheet | `StatLiveSheet` | `sheet.tsx`, `sheet.css`, `everyday.tsx`, `everyday.css`, `icons.tsx` | The hour comes forward in light blue. |
| Two-tone | `StatLiveTwoTone` | `two-tone.tsx`, `two-tone.css`, `everyday.tsx`, `everyday.css`, `icons.tsx` | The name in a block of colour, joined to the hour below it. |

## Props

| Prop | What it is | Without it |
| --- | --- | --- |
| `title` | What is counted. Also the name of the card for a screen reader. | required |
| `items` | What came in, in any order: `{ id, at, label?, value? }`. `at` is an ISO date with its time, `label` says who or what, `value` is a number. Only the newest one shows its name and amount, the others are read out. | required |
| `now` | The time it is, an ISO date with its time. From there the card goes on by itself. | required |
| `people` | How many people are here at this moment. In Swarm every dot is one of them. | the card does not speak of them |
| `format` | How `value` is written: `'number'` or `'money'`. | `'number'` |
| `currency` | Three letters, such as `'EUR'`. Only for money. | `'USD'` |
| `locale` | How numbers and times are written, such as `'de-DE'`. | `'en-US'` |
| `timeZone` | The zone for times that end in `Z` or an offset. Other times are shown as you write them. | `'UTC'` |
| `labels` | Your own words, any of: `people` (`'visitors now'`), `empty` (`'Nothing yet'`), `justNow` (`'Just now'`), `ago` (`'{n} min ago'`), `wait` (`'{n} min wait'`, Turn), `several` (`'{n} at once'`), `dot` (`'One dot is {n}'`, Swarm). | English |
| `icon` | Soft, Sheet and Two-tone: an icon for what is counted. It takes its colour from `currentColor`. | a clock |
| `selected` | The `id` of the item that is picked, or `null`. | the card remembers it by itself |
| `defaultSelected` | The one that is picked at first. | none |
| `onSelect` | Told the `id` when somebody picks one, and `null` when they let go. Of several in one minute it is the newest. | |

Press an order and the card says when it came. Press it again, or press Escape, and it lets go. All orders together take one press of Tab, the arrow keys walk through the hour, Home and End go to the first and the last. A screen reader hears the time, the name, the amount, how long ago it was and how long nothing came after it.

When the card appears, one soft wave runs from the newest to the oldest. After six seconds nothing moves any more, and for somebody who wants less motion nothing moves at all.

## What it cannot do

- Another span than sixty minutes.
- Load by itself. It shows what you hand over, and has no states for loading or an error.
- Open an order. `onSelect` tells you which one was picked, the rest is yours.
- More than one kind of thing in one card, such as orders and returns.
- Turn and Swarm want a box between 340 and about 560 pixels. In a wider one the drawing stays in the middle and keeps its size. Deck and the everyday three fill any width from 340 up.
- Up to 60 items Swarm draws a ball for each. With more, one ball stands for a minute, as a chamber in Turn and a sheet in Deck always do. In a rush the balls make room for each other, so one can lie a little beside its minute.
- Above 400 people one dot of Swarm stands for 2, 5, 10 or more, and the card says so.
- Swarm works out where its dots lie before it can draw. That took 25 milliseconds with 214 people and 0.2 seconds with 12,480 people and 1,284 orders. If you render on the server for many visitors at once, keep that in mind.
- Text from right to left was not tried.
- Old browsers. It needs `light-dark()`, container queries, `:has()` and relative colours. Tested in Chrome on Linux. Not tested in Safari and Firefox.
