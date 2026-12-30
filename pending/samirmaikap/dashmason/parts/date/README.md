# Date and time

In this project: Soft, Sheet, Two-tone and Nest. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/date

Four designs to choose a first day, a last day and a time, or one single day. All of them take the same props, so you change the design by changing one import.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { DateSoft } from './date/soft';

<DateSoft
  title="Orders placed"
  defaultValue={{ from: '2026-12-13', to: '2026-12-19', time: '14:00' }}
  picks={[{ label: 'This month', from: '2026-12-01', to: '2026-12-19' }]}
  labels={{ submit: 'Show orders' }}
  onSubmit={(event) => load(new FormData(event.currentTarget))}
/>;
```

Your own colour: set `--ui-brand` on `<html>`, or on any element that also has `data-theme`. Dark: `data-theme="dark"`.

## The designs

Every design needs its own `.tsx` and `.css`, and these six: `shared.tsx`, `shared.css`, `data.ts`, `read.ts`, `letters.ts`, `shapes.ts`. Soft, Sheet and Two-tone also need `everyday.tsx` and `everyday.css`.

| Design | What it is | Files | Narrowest card |
| --- | --- | --- | --- |
| `DateNest` | A box in a box. The field holds the month, the month holds your days. | `nest` | 348 px |
| `DateSoft` | The calendar is always there. The days you choose are one round band. | `soft` | 340 px |
| `DateSheet` | The calendar is always there. The days you choose come forward over the edges of the sheet. | `sheet` | 340 px |
| `DateTwoTone` | The calendar is always there. Fields, month and time are blocks joined into one piece. | `two-tone` | 340 px |

In the first eight the calendar opens from a field and floats over what stands under it, so nothing on your page moves. The files that begin with `demo` or `check` are not needed in your project.

## Props

Days are written as `2026-12-13` and times as `14:00`, in props, in `onChange` and in the form data. What the reader sees follows `locale`.

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `title` | `string` | required | What the dates are for. It is also the name of the form for a screen reader. |
| `note` | `string` | none | Words at the top right. Soft, Sheet and Two-tone show the number of days there. |
| `fields` | `('from' \| 'to' \| 'day' \| 'time')[]` | `['from', 'to', 'time']` | What is asked. A range is `['from', 'to']`, one day is `['day']` or `['day', 'time']`. |
| `value`, `defaultValue` | `{ from?, to?, day?, time? }` | empty | The answers. `defaultValue` only fills the form at the start. |
| `onChange` | `(value) => void` | none | Hears all answers after every change. |
| `open`, `defaultOpen` | `'from' \| 'to' \| 'day' \| 'time' \| null` | `null` | The field that is open. |
| `onOpenChange` | `(field) => void` | none | Hears which field is open. |
| `onSubmit` | `(event) => void \| Promise<void>` | none | Called when every answer is right. The form stays on the page and says "Dates saved", after your promise if you return one. |
| `action` | `string` | none | Where the browser posts the answers when there is no `onSubmit`. |
| `name` | `string` | none | Stands before the names in the form data: `sale-` gives `sale-from`, `sale-to` and `sale-time`. |
| `required` | `boolean` | `true` | The form is not sent while a field is empty. |
| `disabled` | `boolean` | `false` | Switches the whole form off. |
| `min`, `max` | `string` | none | The first and the last day that can be chosen. |
| `closed` | `string[]` | none | Single days that cannot be chosen. |
| `error` | `{ from?, to?, day?, time? }` | none | Mistakes that you found. One goes when its answer changes. |
| `today` | `string` | the reader's own day | The day with the mark. |
| `picks` | `{ label, from, to }[]` | none | Only for Soft, Sheet and Two-tone: ranges to choose with one press. Three have room. |
| `icon` | `ReactNode` | none | Only for Soft, Sheet and Two-tone: the picture on the button. |
| `children` | `ReactNode` | none | Anything between the dates and the button. Fields of your own are sent with the form. |
| `locale` | `string` | `en-US` | How days, months and times are written, and 12 or 24 hours. |
| `weekStart` | `number` | `0` | The day a week begins with: 0 for Sunday, 1 for Monday. |
| `labels` | `Partial<DateLabels>` | English | The words that the form writes itself. |

## Words

`labels` replaces any of these. Words in curly brackets are filled in for you. The names of days and months come from `locale`.

```ts
{ from: 'From', to: 'To', day: 'Day', time: 'Ends at',
  askFrom: 'First day', askTo: 'Last day', askDay: 'Choose a day', askTime: 'Time',
  submit: 'Save dates', saved: 'Dates saved', length: 'Runs for {days}',
  noDates: 'No dates yet', noLastDay: 'No last day yet', noDay: 'No day yet', off: 'Cannot be changed',
  night: 'Night', morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening',
  missing: '{label} is still empty.', writeDay: 'Write a day like {example}.',
  writeMonth: 'Write the month as a word, like {example}.', writeTime: 'Write a time like {example}.',
  tooLong: '{month} has {days}.', tooEarly: 'The first day is {day}.', tooLate: 'The last day is {day}.',
  closed: '{day} cannot be chosen.' }
```

The rest is only for a screen reader and for the buttons without words. It stands with these in `data.ts`.

## Good to know

- Every field can be typed in: `9 jan`, `Jan 9`, `24`, `2027-01-09`, `tomorrow`, and `16:15`, `1615`, `9` or `2:30 pm`. Without a year it is the nearest such day. `1/9` is two different days to two readers, so the form asks for the month as a word.
- A range is three presses: the field, the first day, the last day. A last day before the first changes places with it.
- Keys: arrow down goes from the field into the calendar. There the arrows go from day to day, Home and End to the ends of the week, Page Up and Page Down to another month, with Shift to another year. Enter chooses, Escape closes and changes nothing.
- The calendar offers quarters of an hour. Any minute can be typed.
- The last day counts: 13 to 19 December is 7 days.
- For 24 hours in American English write `locale="en-US-u-hc-h23"`.
- In a narrow card the fields leave out the weekday, all of them or none.
- `today` is read where the reader is, once the page is alive. Give it yourself if the server should mark it.

## What it cannot do

- No time zones: a day is a day on the calendar of the reader. Say in `note` or `labels` which place is meant.
- No start time beside the end time, and no two months next to each other.
- One rule for closed days: a first day, a last day and a list. A range may run over a closed day.
- Months that a language writes as figures, as Czech and Japanese do, are typed as `2027-01-09` or chosen in the calendar.
- It needs a browser with `light-dark()`, relative colours and container queries: Chrome 123, Safari 17.5, Firefox 128 or newer.
