# Calendar

In this project: Soft, Sheet, Two-tone and Nest. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/calendar

A month and its weeks, with events that can be added, changed and moved: deliveries, bookings, releases. Four designs with the same props, so you swap one for another by changing the import.

## Use it

```tsx
import '../theme.css';
import { CalendarSoft } from './soft';

<CalendarSoft
  kinds={[{ id: 'delivery', label: 'Delivery', icon: <Truck /> }, { id: 'team', label: 'Team' }]}
  defaultItems={[{ id: '1', label: 'Linen delivery', kind: 'delivery', start: '2026-12-15T10:00', end: '2026-12-15T11:30' }]}
  onChange={(items) => save(items)}
/>
```

Copy the files of the design you want, and with every design `shared.tsx`, `shared.css` and `data.ts`:

| Design | What it is | Its files |
| --- | --- | --- |
| `CalendarSoft` | A month and a week to switch between, every event a soft block. | `soft.*`, `everyday.*` |
| `CalendarSheet` | The same on one sheet with thin lines. | `sheet.*`, `everyday.*` |
| `CalendarTwoTone` | The same with the name of an event in the colour of its kind. | `two-tone.*`, `everyday.*` |
| `CalendarNest` | The month is a deep plate, the week you are in lies in it, large. | `nest.tsx`, the drawing |

`name.*` is a `.tsx` and a `.css`. "The drawing" is `drawn.tsx`, `drawn.css`, `pen.tsx`, `pieces.tsx`, `plan.ts` and `shapes.ts`. Take the icons from a package of your choice.

The calendar is as wide as the box you put it in, from 720 px up. Set `--ui-brand` on the same element as `data-theme`, or on `:root`, and every colour follows.

## Props

| Prop | What it is | Without it |
| --- | --- | --- |
| `kinds` | What an event can be: `{ id, label, icon? }`. Their order decides the colours. Only Soft, Sheet and Two-tone show the icon. | required |
| `items` | The events. Then you decide, and `onChange` tells you what was changed. | the calendar keeps them by itself |
| `defaultItems` | The events at the beginning. | none |
| `onChange` | An event was added, changed, moved or removed, or that was undone: all events. | |
| `selected` | The day that is chosen, such as `'2026-12-19'`. It decides which month is seen. | the calendar keeps it by itself |
| `defaultSelected` | The day that is chosen at the beginning. | today |
| `onSelect` | Another day was chosen. | |
| `open` | The `id` of the event whose window is open, or `null`. | the calendar keeps it by itself |
| `defaultOpen` | The event whose window is open at the beginning. | none |
| `onOpenChange` | A window of an event was opened or closed. | |
| `view` | `'month'` or `'week'`. Only in Soft, Sheet and Two-tone, the others show both together. | the calendar keeps it by itself |
| `defaultView` | The view at the beginning. | `'month'` |
| `onViewChange` | The other view was pressed. | |
| `hours` | First and last hour of a working day, whole numbers. An event outside makes every day longer. | `[8, 18]` |
| `weekStart` | The first day of a week: `0` is Sunday, `1` is Monday. | `0` |
| `now` | What time it is, such as `'2026-12-19T14:06'`. | the clock of the browser |
| `timeZone` | The place whose clock counts, such as `'Europe/Berlin'`. | the zone of the reader |
| `locale` | How days and months are written, such as `'de-DE'`. | `'en-US'` |
| `labels` | Your own words. All of them stand at the top of `data.ts` as `defaultLabels`. | English |

An event is `{ id, label, start, end?, kind?, series?, aside?, closed? }`:

- `start: '2026-12-17'` is the whole day, and `end: '2026-12-19'` its last day. `start: '2026-12-17T09:30'` is a time, and `end` the time it ends on the same day. Without `end` it is a moment.
- `series` is the same word in events that come back, such as a daily pickup. On days that touch they are drawn as one.
- `aside` runs beside the work and takes no time, such as a discount. `closed` means nobody works on these days.

## How it is used

- **Mouse.** Press an event to change it, or drag it to another day or hour. Draw on empty room for a new one. Press a day for the list of its events: in the seven drawings the first press goes there and the second opens the list. In the week of Soft, Sheet and Two-tone a press on an empty hour begins a new event there.
- **Keys.** Tab goes to the day, then to the events. Arrows, Home and End walk, Page Up and Page Down go by month or week. On an event, Shift and an arrow moves it, Enter opens it, Delete removes it. Escape closes without the change. In Shelf up and down go by day, because its days stand under each other.
- **Undo.** Every change says what happened and can be taken back for nine seconds. In the seven drawings Ctrl or Cmd and Z do it too.
- **More than fits** is counted, and the count opens the list of the day.

Taken hours are the hours in which something is on. Two events at once count once, and an event for the whole day takes all of it.

## What it cannot do

- Rules for repeating. Give every day its own event with the same `series`.
- An event with hours that goes over midnight. It ends with its day, and so it is given back once it was changed.
- More than two events `aside` in the same week, or more than two moments on the same day, in some of the seven drawings. The list of the day has all of them.
- Steps smaller than half an hour with the mouse, the keys or the window. Other times are shown as you give them.
- More than six kinds in colours of their own: the seventh wears the first colour again.
- Times from another zone. `start` and `end` are written as the clock on the wall shows them.
- Columns side by side for rooms, people or machines. It shows the dates of one team or one room.
- Twelve hour clocks. Hours are written as 14:30 in every language.
- Text from right to left, a view of a year, guests, reminders, loading or error states.
- A width below 720 px. The calendar has no form for phones.
- Drawing a new event with a finger, and in Soft, Sheet and Two-tone also dragging one. "New event" and the window of the event do all of it.
- Clock draws a day of more than 12 hours on a face of 24.
- Old browsers. It needs `light-dark()`, `color-mix()`, `:has()`, `oklch(from …)` and container queries. Tested on Linux in Chrome, in Firefox and in WebKit, the engine of Safari. Not tested in Safari itself.
