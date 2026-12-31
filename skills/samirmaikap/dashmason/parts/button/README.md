# Button

In this project: Soft, Sheet, Two-tone and Nest. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/button

Four designs for the buttons of a card: one main action, up to three others beside it. All of them take the same props, so you change the design by changing one import.

- `ButtonSoft`: every button has a round icon.
- `ButtonSheet`: the other actions share one frame, and the main one stands in front.
- `ButtonTwoTone`: the icon in a block of colour, joined to the word.
- `ButtonNest`: every button lies inside the one before it.

In the last eight a light runs through the main button while it works, and its last bit comes off and becomes Undo or Try again.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { ButtonSoft } from './button/soft';

<ButtonSoft
  label="Order #4827"
  labels={{ working: 'Creating label', done: 'Label created', failed: 'Label not created' }}
  onUndo={() => deleteLabel()}
  items={[
    { label: 'Create shipping label', onClick: () => createLabel() }, // returns a promise
    { label: 'Edit order', href: '/orders/4827/edit' },
    { label: 'Refund', onClick: () => setRefund(true) },
    { label: 'More actions', iconOnly: true, open: menu, onClick: () => setMenu(!menu) },
  ]}
/>;
```

One button alone: give `items` one entry. It is as wide as its words and stands in a line with others.

Your own colour: set `--ui-brand` on `<html>`, or on any element that also has `data-theme`. Dark: `data-theme="dark"`.

What each design needs beside `theme.css`:

| Design | Files |
| --- | --- |
| Soft | `soft.tsx`, `soft.css`, `everyday.tsx`, `shared.ts` |
| Sheet | `sheet.tsx`, `sheet.css`, `everyday.tsx`, `shared.ts` |
| Two-tone | `two-tone.tsx`, `two-tone.css`, `everyday.tsx`, `shared.ts` |
| Nest | `nest.tsx`, `nest.css`, `set.tsx`, `set.css`, `shapes.ts`, `sizes.ts`, `shared.ts` |

## Props of the set

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `items` | `ButtonItem[]` | required | The buttons. The first one is the main action. Up to four. |
| `label` | `string` | none | What the buttons belong to, such as "Order #4827". For a screen reader. |
| `status` | `'rest' \| 'working' \| 'done' \| 'failed'` | none | What the main button shows, steered by you. |
| `defaultStatus` | the same | `rest` | What it shows first, when it steers itself. |
| `onStatusChange` | `(status) => void` | none | Hears of every change. |
| `onUndo` | `() => void` | none | Takes the action back. Without it there is no Undo. Soft, Sheet and Two-tone have no Undo. |
| `labels` | `Partial<ButtonLabels>` | English | The words that the main button writes itself, see below. |
| `padding` | `number` | `0` | The padding of your card in px. Horizon and Arc reach over it to the edge of the card. |
| `children` | `ReactNode` | none | What stands above the buttons. Arc puts it beside them where there is room. |

## Props of one button

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `label` | `string` | required | What it does. Also its name for a screen reader. |
| `icon` | `ReactNode` | none | Any icon that takes its colour from `currentColor`. Shown by Soft, Sheet, Two-tone, Corner, Horizon and Arc. |
| `iconOnly` | `boolean` | `false` | Shows the icon alone, three dots if there is none. For the last button of a set. |
| `onClick` | `(event) => unknown` | none | On the main button: return a promise, and the button shows that it works until the promise answers. |
| `href` | `string` | none | Makes it a link. |
| `type` | `'button' \| 'submit'` | `button` | `submit` sends the form that it stands in. |
| `disabled` | `boolean` | `false` | Switches it off. |
| `hint` | `string` | none | Why it is switched off. Soft, Sheet and Two-tone write it under the buttons, the others show it when somebody points at the button or reaches it with the keyboard. |
| `open` | `boolean` | none | For a button that opens a menu: whether it is open now. |
| `kind` | `'main' \| 'second' \| 'quiet'` | `main` | How loud a button is that stands alone. In a set the order decides. |

## Words

`labels` replaces any of these. `undone` is only heard by a screen reader.

```ts
{ working: 'Working', done: 'Done', failed: 'Not done', undo: 'Undo', undone: 'Undone', again: 'Try again' }
```

## Good to know

- The button shows that it works for at least 0.4 seconds, or it would only flicker. The light stops at the end and waits there for the answer.
- Done stays until somebody presses Undo or you set `status`. To go back by yourself, set `status` to `rest`.
- A promise that is rejected shows `failed`. The error itself is not passed on, so write it down in your `onClick`.
- A double click runs once, and Undo hears nothing for the first 0.6 seconds.
- Where the place is too narrow, words end in dots and the whole name stays for a screen reader. The bar of Fuse, Nest and Waves needs about 420 px for words as long as in the example, Hook and Pocket need 300 px.
- With reduced motion nothing runs or turns.
- All designs are client components and are drawn on the server too. The server guesses the width of the words, and the browser measures them at once.

## What it cannot do

- Only the main button shows work, done and failed. For another button, use a set of one.
- No more than four buttons. Put the rest in a menu behind the last one.
- The menu itself is not in here.
- Links are plain `<a>` elements. With a router they load the whole page, unless your router catches links by itself.
- Words run from left to right.
- It needs a browser with `light-dark()`, relative colours and container queries: Chrome 123, Safari 17.5, Firefox 128 or newer.
