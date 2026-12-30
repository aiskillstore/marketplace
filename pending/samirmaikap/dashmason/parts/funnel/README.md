# Where people drop out

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/funnel

After which step do most people leave, and how many come to the end? From a visit to an order, from a search to a booking, from a sign-up to a subscription. Three designs with the same props, so you swap one for another by changing the import.

## Use it

```tsx
import '../theme.css';
import { FunnelSoft } from './soft';

<FunnelSoft
  title="From visit to order, today"
  unit="visits"
  items={[
    { label: 'Visited the shop', value: 6840 },
    { label: 'Looked at a product', value: 3215 },
    { label: 'Put it in the cart', value: 742 },
    { label: 'Went to pay', value: 318 },
    { label: 'Ordered', value: 142 },
  ]}
  labels={{ end: '{share} of all visits end in an order' }}
/>
```

The chart is as wide as the box you put it in, from 340 px up. Set `--ui-brand` on the same element as `data-theme`, or on `:root`, and every colour follows.

## The designs and their files

Every design needs `shared.tsx`, `shared.css`, `data.ts` and `drawing.ts`, and these:

| Design | Import | Files | Shows |
| --- | --- | --- | --- |
| Soft | `FunnelSoft` | `soft.tsx`, `soft.css`, `everyday.tsx`, `everyday.css` | a numbered block for each step with its bar, and between two blocks how many leave |
| Sheet | `FunnelSheet` | `sheet.tsx`, `sheet.css`, `everyday.tsx`, `everyday.css` | one sheet with a bar for each step, and one step comes forward |
| Two-tone | `FunnelTwoTone` | `two-tone.tsx`, `two-tone.css`, `everyday.tsx`, `everyday.css` | one part of each bar goes on to the next step, the other one leaves |

## Props

| Prop | What it is | Without it |
| --- | --- | --- |
| `title` | The heading, also the name of the chart for screen readers. | required |
| `items` | The steps in their order: `{ label, value }`. `value` is how many came to the step. Everyone in a step has been in the one before it. Each `label` has to be different. | required |
| `unit` | Who or what is counted, in the plural: `'visits'`. | `'people'` |
| `locale` | How numbers are written, such as `'de-DE'`. | `'en-US'` |
| `selected` | The `label` of the step in front, or `null` for the one after which the largest share leaves. Then you decide, and `onSelect` tells you what was chosen. | the card keeps it by itself |
| `defaultSelected` | The step in front at the beginning, if the card keeps it by itself. | the one after which the largest share leaves |
| `onSelect` | Another step was chosen: its `label`, or `null` for the way back. | |
| `labels` | Your own words, any of: `leave`, `leaveAfter`, `count`, `end`, `ended` (Carve), `hundred` (Hundred), `empty`. In them `{share}`, `{step}`, `{part}`, `{whole}` and `{unit}` are filled in. | English |

These are the words without `labels`:

| Name | Words |
| --- | --- |
| `leave` | `{share} leave` |
| `leaveAfter` | `{share} leave after {step}` |
| `count` | `{part} of {whole}` |
| `end` | `{share} of all {unit} come to the end` |
| `ended` | `Where {whole} {unit} ended` |
| `hundred` | `Out of 100 {unit}` |
| `empty` | `No {unit} yet` |

The words above, or on the field in Carve, put the share in large and the rest of the sentence under it.

One step is always in front. In Axle, Carve and Hundred a press chooses another one, and Escape leads back to the first choice. In Soft, Sheet and Two-tone pointing is enough, and `onSelect` hears that too. The arrow keys walk through the steps, Home and End go to the first and the last one. All steps together take one press of Tab. Screen readers hear the name, the number and the loss of every step.

Axle, Carve and Hundred move for 380 ms when you choose another step, and not at all for a reader who asked for less movement.

## How it counts

- The share of a step is how many leave after it, out of all who came to it. The largest one is in front at first. If two are the same, it is the first of them.
- The share of the last step is how many of all came to the end.
- Shares are whole percent, with one digit more under ten. It never says 100% while somebody stayed, and never 0% when somebody left.
- A step that is larger than the one before it is drawn as large as the one before. Its number stays as it is.
- Something that is no number, or below zero, counts as 0.

## What it cannot do

- Money. It counts people, visits, orders.
- Several ways beside each other, such as phone and desktop.
- More than eight steps, or less than three, are not what it was drawn for. One and two still work.
- Axle and Carve write on the drawing only when every word has room there. In a narrow box, with many steps or with long names the words stand in a row under it.
- Carve leaves the count out where a field is too small for it. Screen readers still hear it.
- Loading or error states.
- Text from right to left inside the drawing: the steps always run from left to right.
- Old browsers. It needs `light-dark()`, container queries and relative colours. Tested on Linux in Chrome. Not tested in Firefox and Safari.

Carve counts about 48,000 points to find its cuts. That takes about a tenth of a second on the server for each chart, and once in the browser for each width.
