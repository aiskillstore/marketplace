# Steps

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/steps

Three designs for a card that shows how far something is: what is done, what is now, what is to come. All take the same props, so you change the design by changing one import.

- `StepsSoft`: every step is a soft block. The one you look at is outlined.
- `StepsSheet`: one sheet. The step you look at comes forward.
- `StepsTwoTone`: a block of colour for how far it is, joined to the words.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { StepsSoft } from './steps/soft';

<StepsSoft
  title="Order #4827"
  defaultValue={2}
  onChange={(done) => save(done)}
  items={[
    { value: 'place', label: 'Place', doneLabel: 'Placed', detail: '13:15', message: 'Online store, 4 items' },
    { value: 'pay', label: 'Pay', doneLabel: 'Paid', detail: '$312.40', message: 'Card ending 0418' },
    { value: 'ship', label: 'Ship', doneLabel: 'Shipped', content: '2210 Alder St, Seattle', action: { label: 'Mark as shipped' } },
  ]}
/>;
```

Your own colour: set `--ui-brand` on `<html>`, or on any element that also has `data-theme`. Dark: `data-theme="dark"`.

What each design needs beside `theme.css`:

| Design | Files |
| --- | --- |
| Soft, Sheet, Two-tone | its own `.tsx` and `.css`, `everyday.tsx`, `everyday.css`, `shared.tsx` |

## Props

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `title` | `string` | required | The heading of the card. |
| `items` | `StepItem[]` | required | The steps, in order. |
| `value` | `number` | none | How many steps are done, when you keep it yourself. The next one is now. Then change it in `onChange`. |
| `defaultValue` | `number` | `0` | How many steps are done at the start. |
| `onChange` | `(value: number) => void` | none | Called with the new number when somebody finishes a step. |
| `selected` | `string` | none | The step you look at, when you keep it yourself. Then change it in `onSelect`. |
| `defaultSelected` | `string` | the step that is now | The step you look at in the beginning. |
| `onSelect` | `(value: string) => void` | none | Called with the `value` of the step that somebody opens. |
| `labels` | `Partial<StepsLabels>` | English | The words the card writes itself: `empty`, `now`, `todo`, `next`, `done`, `failed`, and `progress`, a function that gets both numbers. |

## Props of one step

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `value` | `string` | required | What `selected` and `onSelect` call this step. |
| `label` | `string` | required | The name of the step, as something to do: "Ship". |
| `doneLabel` | `string` | `label` | The name once it is done: "Shipped". |
| `detail` | `string` | none | The main fact, which a finished step still shows. |
| `message` | `string` | none | One sentence that stands large. |
| `content` | `ReactNode` | none | Anything else that belongs in the step. |
| `action` | `{ label, icon?, onClick?, disabled? }` | none | The button of the step. It is there while the step is now. |
| `error` | `string` | none | What went wrong. While the step is now it stands in place of `message`, and the step stands out. |
| `icon` | `ReactNode` | none | Any icon that takes its colour from `currentColor`, for Pocket, Parcel, Soft, Sheet and Two-tone. |

## How much room a card needs

| Design | Narrowest card | Steps |
| --- | --- | --- |
| Soft, Sheet, Two-tone | 340 px | any number |

Folders and Stairs are this narrow with short names. A name like "Passport checked" ends in dots there, and is whole from 420 px on.

## Good to know

- The button finishes its step: the number goes up, the card moves on to the next step, and `onChange` hears it. When something has to happen first, give the action an `onClick`. Then the button only calls that, and you finish the step yourself with `value`.
- Steps that are done can be opened again to look back. When the steps move on, the card goes to the step that is now.
- A second press within half a second is taken as a double press, so it never finishes two steps.
- With the keyboard: Tab goes through the steps and into the open one, Enter or Space opens a step. The arrow keys, Home and End move between the steps you can open. After the button the keyboard goes on at the next step.
- The drawn designs keep room for the longest text, so nothing under the card moves. Eclipse gets higher when the open text does not fit into its circle. Soft, Sheet and Two-tone are as high as the open text.
- Soft, Sheet and Two-tone lie beside each other in a wide card and under each other in a narrow one. With more than five steps they change over earlier.
- In Drum and Fan the closed steps turn their words. On a narrow field the name comes first, and a fact that would show only a few letters is left out. The button in them always has an arrow, so the icon of an action is not shown there.
- Drum has no card of its own: it stands free on your page, with the heading on its lid.
- Drum and Fan turn to a step in about half a second. Where the reader asked for less movement, they are there at once.
- A name or a fact that does not fit ends in dots, and pointing at it shows both in full. Soft, Sheet and Two-tone always show everything.
- All steps are rendered, also the closed ones. Give a step that is slow to make its `content` only when it is open.
- The card is drawn on the server for a width of 480 px, and drawn again for the real width before you see it move. It can also start hidden.

## What it cannot do

- One step is now, and the steps go in order. No two steps at the same time, no step that is skipped.
- Steps to come cannot be opened.
- The button does not go back. To undo a step, lower `value` yourself.
- The middle of Clock has room for about four lines and a button. A longer text scrolls there.
- It needs a browser with `light-dark()`, relative colours and `:has()`: Chrome 123, Safari 17.5, Firefox 128 or newer. Where a browser cannot slide a path, the shapes change at once.
