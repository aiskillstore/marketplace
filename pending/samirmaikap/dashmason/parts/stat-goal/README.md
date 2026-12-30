# Against a goal

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/stat-goal

Three designs for one figure against its goal: will the month make it? All take the same props, so you change the design by changing one import.

- `StatGoalSoft`: one thick round bar is the month. Today lies on it as a round button, and the money runs past it.
- `StatGoalSheet`: one sheet with a line round it. The bar goes from edge to edge, and today comes forward.
- `StatGoalTwoTone`: money over time, block on block. The longer one leads.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { StatGoalSoft } from './stat-goal/soft';

<StatGoalSoft
  label="December"
  value={301240}
  goal={380000}
  from="2026-12-01"
  to="2026-12-31"
  today="2026-12-19"
  format="money"
/>;
```

Your own colour: set `--ui-brand` on `<html>`, or on any element that also has `data-theme`. Dark: `data-theme="dark"`.

What each design needs beside `theme.css`:

| Design | Files |
| --- | --- |
| Soft | `soft.tsx`, `soft.css`, `everyday.tsx`, `everyday.css`, `shared.ts` |
| Sheet | `sheet.tsx`, `sheet.css`, `everyday.tsx`, `everyday.css`, `shared.ts` |
| Two-tone | `two-tone.tsx`, `two-tone.css`, `everyday.tsx`, `everyday.css`, `shared.ts` |

## Props

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `label` | `string` | required | The name on the card, such as "December" or "New subscriptions". |
| `value` | `number \| null` | required | What is in so far. `null` when there is no figure yet. |
| `goal` | `number \| null` | required | What has to be in when the last day ends. `null` when no goal is set. |
| `from`, `to` | `string` | required | The first and the last day, as ISO dates such as `2026-12-01`. |
| `today` | `string` | required | The day it is, as an ISO date. It comes from you, so the server and the browser draw the same. |
| `format` | `'number' \| 'money'` | `number` | How the amounts are written. |
| `digits` | `number` | `0` | Digits after the point. |
| `locale` | `string` | `en-US` | The language and habits for numbers and dates. |
| `currency` | `string` | `USD` | The currency, with `format="money"`. |
| `forecast` | `number \| null` | the pace so far | What it will come to by the last day, when you know better. `null` leaves it out, and the card says what is still to go. |
| `emptyText` | `string` | `Nothing yet` | Words in place of the figure when `value` is `null`. |
| `error` | `string` | none | Words in place of the figure when it could not be loaded. |
| `labels` | `Partial<GoalLabels>` | English | The words that the card writes itself, see below. |
| `weekStart` | `number` | `0` | Ahead: the first day of a week, 0 is Sunday and 1 is Monday. |
| `defaultSelected` | `string \| null` | `null` | Ahead: the day that is pressed at first, as an ISO date. |
| `selected` | `string \| null` | none | Ahead: the day that is pressed, when you want to steer it yourself. |
| `onSelect` | `(date: string \| null) => void` | none | Ahead: somebody pressed a day, or let go of it. |

The other three designs take the props of Ahead too and do nothing with them.

## Words

`labels` replaces any of these. The words in braces are filled in for you.

```ts
{ goal: 'of {goal}',
  ahead: { one: '{days} day ahead.', other: '{days} days ahead.' },
  behind: { one: '{days} day behind.', other: '{days} days behind.' },
  onTrack: 'On track.', reached: 'Goal reached.', missed: 'Goal missed.',
  forecast: 'On course for {amount}', leftToday: '{amount} to go today', left: '{amount} to go',
  short: '{amount} short', more: '{amount} more than planned', exact: 'Exactly as planned',
  starts: 'Starts on {day}', noGoal: 'No goal set yet', empty: 'Nothing yet',
  due: 'Due by {day}', covered: 'Already in',
  // Only heard by a screen reader
  days: '{label}, day by day', day: '{day}: {amount} due. {left}', today: 'Today, {day}' }
```

`ahead` and `behind` can have a form for every kind of number that your language knows: `few` and `many` in Polish, for example. The browser picks the right one.

## Good to know

- **Every day is an equal part of the goal, and only whole days count.** With $380,000 for 31 days, $301,240 covers 24 days.
- Today is not over, so nothing is late before tomorrow. "On track" means that all days before today are covered.
- The forecast is the pace up to and including today, carried on to the last day. Early in the month it jumps a lot, so give your own `forecast` when you have a better one.
- What is due is rounded up, so what is due less what is in is what is to go.
- Before `from` the card says when it starts. After `to` it says whether the goal was reached, and by how much.
- In Ahead the whole plate is one stop for the Tab key. The arrow keys, Home, End, Page Up and Page Down walk over the days, Enter and the space bar press, and Escape lets go. The card keeps its height when a day is pressed. Without a goal, and with an `error`, no day can be pressed.
- Up to seven days stand in one row in Ahead. More days stand under their weekdays.
- Colour never says something alone: the card also says "5 days behind", and in Soft, Sheet and Two-tone there is a sign beside it.
- Ahead is at most 640 px wide, the other three at most 720 px. All of them work from 300 px on.
- In Sheet, today stands out over the bar, and on the first and last day up to 8 px over the side of the card. Leave that much room around it.
- All four are client components, because they measure themselves. They are drawn on the server too.

## What it cannot do

- **No days that weigh more than others.** A shop that sells most at the weekend looks "behind" on a Friday.
- **Only goals where more is better.** A budget that must not be passed needs another card.
- Ahead is made for a week up to about six weeks. A quarter becomes 13 or 14 rows. The other three take any length.
- No loading state and no "Try again" button. Show your own placeholder until the figure is there.
- The card is no link. Put your own link beside it.
- It needs a browser with `light-dark()`, relative colours and container queries: Chrome 123, Safari 17.5, Firefox 128 or newer.
