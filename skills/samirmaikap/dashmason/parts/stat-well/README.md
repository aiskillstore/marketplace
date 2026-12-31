# Is all well

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/stat-well

Three designs for one question: do I have to do something? All take the same props, so you change the design by changing one import.

- `StatWellSoft`: what needs you is one large block. All that is fine stands small below it.
- `StatWellSheet`: what needs you comes forward with its button. The rest lies on the sheet below.
- `StatWellTwoTone`: a large block for what needs you, joined to one small block for each thing.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { StatWellSoft } from './stat-well/soft';

<StatWellSoft
  items={[
    { name: 'Payments', status: 'All going through', isFine: true },
    { name: 'Delivery', status: 'On time', isFine: true },
    { name: 'Website', status: 'Up for 41 days', isFine: true },
    { name: 'Stock', status: '4 products low', isFine: false, action: 'Order more' },
  ]}
  onAct={(index) => orderMore()}
  onUndo={(index) => cancelTheOrder()}
/>;
```

Your own colour: set `--ui-brand` on `<html>`, or on any element that also has `data-theme`. Dark: `data-theme="dark"`.

What each design needs beside `theme.css`:

| Design | Files |
| --- | --- |
| Soft | `soft.tsx`, `soft.css`, `everyday.tsx`, `everyday.css`, `shared.tsx` |
| Sheet | `sheet.tsx`, `sheet.css`, `everyday.tsx`, `everyday.css`, `shared.tsx` |
| Two-tone | `two-tone.tsx`, `two-tone.css`, `everyday.tsx`, `everyday.css`, `shared.tsx` |

`icons.tsx` has the icons of the demo. Use them or bring your own. The files that begin with `demo` or `check` are not needed in your project.

## Props

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `items` | `StatWellItem[]` | required | What is watched, see below. |
| `onAct` | `(index: number) => void \| Promise<unknown>` | none | The button of a thing was pressed: its place in `items`. If you return a promise and it fails, the thing needs you again. |
| `onUndo` | `(index: number) => void` | none | Somebody takes the press back. Without it, a press cannot be taken back. |
| `label` | `string` | `Is all well` | The name of the card, for screen readers. |
| `error` | `string` | none | Words in place of all things when they could not be loaded. |
| `labels` | `Partial<StatWellLabels>` | English | The words that the card writes itself, see below. |

One thing:

| Field | Type | What it does |
| --- | --- | --- |
| `name` | `string` | What is watched, such as "Payments". Every name only once. |
| `status` | `string` | How it is, in a few words: "4 products low". |
| `isFine` | `boolean` | Nothing has to be done. |
| `action` | `string` | What the button says. Without it there is no button, only the words. |
| `done` | `string` | How it is after the press, such as "Sent again". Default: `labels.sent`. |
| `icon` | `ReactNode` | A picture of about 22 px in `currentColor`, for Soft, Sheet and Two-tone. Socket has none. |

## Words

`labels` replaces any of these. The words in braces are filled in for you.

```ts
{ well: 'All well', calm: 'Nothing to do', none: 'Nothing to watch yet', sent: 'On its way',
  waiting: '{name}, {status}, needs you',
  more: '{count} more', fine: 'All fine', oneOpen: '1 needs you', open: '{count} need you',
  back: 'Take it back' }
```

## Good to know

- One thing stands in front. When more than one needs you, it is the first of them in `items`. The others come first in the list, and a press brings one to the front.
- After the press the card says `done` at once, and does not wait for your answer. When your promise fails, the thing comes back, and you say why.
- You do not have to change `items` after a press. When you do, and the thing is fine, it stays in front with its new words.
- New data never takes a thing away from under the pointer. The next one comes to the front when the thing there needs nobody any more.
- In Socket the whole disc takes a press back, in the other three a button does. Escape works in all of them.
- With `error` the card is coral. A list that could not be loaded does not say that all is well.
- After a press the focus stays in the large place, and what is new there is read out.
- Socket writes five lines. With more things, the last line counts the rest and says how many of them need you.
- The width comes from its place. Socket draws up to 480 px, and in a wider card the list has more room. The everyday designs put the small things beside each other from 440 px.
- All designs are client components and are drawn on the server too.

## What it cannot do

- They need about 340 px. There the button of Socket has room for about 12 letters, and for 16 from 480 px. A longer one ends in dots.
- The action is a button, not a link. Go to another page in `onAct`.
- A thing is fine or it needs you. There is no state between the two.
- No loading state and no "Try again" button. Show your own placeholder until the things are there.
- It needs a browser with `light-dark()`, relative colours and container queries: Chrome 123, Safari 17.5, Firefox 128 or newer.
