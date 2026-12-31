# Time plan

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/time-plan

Tasks on their days: what is done, what runs today, what comes next, and who waits for whom. A new collection, a renovation, a software version. Three designs with the same props, so you swap one for another by changing the import.

## Use it

```tsx
import '../theme.css';
import { TimePlanSoft } from './soft';

<TimePlanSoft
  title="Spring collection"
  today="2026-12-19"
  locale="en-GB"
  tasks={[
    { id: 'choose', name: 'Choose products', who: 'Mira Okafor', start: '2026-11-30', end: '2026-12-08', done: 100 },
    { id: 'photos', name: 'Take photos', who: 'Lena Fischer', start: '2026-12-11', end: '2026-12-20', done: 80, after: ['choose'] },
    { id: 'open', name: 'Open the shop', who: 'Mira Okafor', start: '2027-01-04', end: '2027-01-07', after: ['photos'] },
  ]}
/>
```

Copy the files of the design you want, and with every design `shared.tsx`, `shared.css` and `data.ts`:

| Design | What it is | Its files |
| --- | --- | --- |
| `TimePlanSoft` | A pale block for each task, with its bar on the days. | `soft.*`, `everyday.*`, `icons.tsx` |
| `TimePlanSheet` | The same as a sheet with fine lines. | `sheet.*`, `everyday.*`, `icons.tsx` |
| `TimePlanTwoTone` | Each task in the colour of its state, joined to its days. | `two-tone.*`, `everyday.*`, `icons.tsx` |

`name.*` is a `.tsx` and a `.css`.

The card is as wide as the box you put it in, from 340 px up. Its height follows from the plan and does not change with a press. From 900 px on Aisle runs from left to right, below that from top to bottom. Set `--ui-brand` on the same element as `data-theme`, or on `:root`, and every colour follows.

## Props

| Prop | What it is | Without it |
| --- | --- | --- |
| `title` | What is planned, such as `"Spring collection"`. Also the name of the card for screen readers. | required |
| `tasks` | The tasks, see below. | required |
| `today` | The day it is, such as `'2026-12-19'`. The card has no clock, so the server and the browser draw the same. | required |
| `locale` | How dates, numbers and lists are written, such as `'de-DE'`. | `'en-US'` |
| `selected` | The `id` of the task that stays pressed, or `null`. Then you decide, and `onSelect` tells you what was pressed. | the card keeps it by itself |
| `defaultSelected` | The task that is pressed at the beginning. | none |
| `onSelect` | A task was pressed: its `id`, or `null` for the way back to the whole plan. | |
| `labels` | Your own words, see below. | English |

A task is `{ id, name, start, end?, who?, done?, after? }`. `start` and `end` are days, and both count. Without `end` it is a moment, such as an opening. `done` is in percent. `after` has the ids of the tasks it waits for. An `end` before the `start` counts as a moment, and an id that is not there is left out.

`labels` takes any of the words in `defaultLabels` in `data.ts`, such as `today`, `done` or `until` (`'until {task}, {date}'`). Put your words around the names in braces.

A press on a task shows its days, who does it, how far it is and what it waits for. The tasks it waits for keep their colour, the others step back. A second press or Escape goes back. In Soft, Sheet and Two-tone pointing at a task is enough to see it. In the drawings the Tab key stops once, in the other three at every task. The arrow keys, Home and End go from task to task, Enter or Space presses. Screen readers hear every task in one sentence.

## What it cannot do

- Move a task. It shows a plan, it does not change it.
- Hours. The smallest step is a day.
- Check your plan. A task that begins before the one it waits for is drawn on its days as you gave them.
- Many tasks at the same time. Pillars, Quadrant and Aisle are clear up to about four side by side. With six the names have no room in a narrow card.
- A name without room is left out of the drawing, never cut. A press, the keys and a screen reader still say it. In Quadrant this happens first, in tasks near the corner.
- Very long words. In Soft and Sheet a single word of more than 24 letters breaks into two lines, in a narrow Two-tone one of more than 17.
- Who waits for whom is seen where the two touch: a peg in Pillars, a tongue in Aisle, a slice under a slice in Quadrant. Where a third task lies between them, only a press tells it.
- Tasks of no or few days in a long plan are drawn at least 5 px thick.
- Before the first day and after the last one the drawings have no mark for today. The words at the top say how many days it is.
- Pillars is about 740 px high for every plan longer than twelve days. Quadrant is as high as it is wide, up to about 700 px.
- The drawings run from left to right in every language.
- Old browsers. It needs `light-dark()`, `color-mix()`, colours with `from`, and container queries. Tested in Chrome on Linux with React 19. Not tested in Firefox or Safari.
