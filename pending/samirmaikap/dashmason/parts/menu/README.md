# Menu

In this project: Soft, Sheet, Two-tone and Nest. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/menu

Four designs for the actions behind a button "More", or behind three dots in every row of a table or a list. All take the same props, so you change the design by changing one import.

In six the menu and what it belongs to are one drawn block:

- `MenuNest`: the actions lie inside a case.

Three are a list under the button:

- `MenuSoft`: button and menu share one outline.
- `MenuSheet`: a sheet, with the button on its edge.
- `MenuTwoTone`: the icons run on below the button, joined to the names.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { MenuSoft } from './menu/soft';

<MenuSoft
  title="order #4827"
  items={[
    { label: 'Edit order', onSelect: () => openEditor() },
    { label: 'Print packing slip', done: 'Printed', onSelect: () => print() },
    { label: 'Refund', disabled: true, hint: 'Nothing paid' },
  ]}
  danger={{ label: 'Cancel order', question: 'Cancel order #4827?', done: 'Cancelled', onSelect: () => cancel() }}
/>;
```

If `onSelect` returns a promise, the menu stays open: three dots while it is at work, then the word in `done`, and a moment later it closes. If the promise fails, "Try again" stands there and another press runs it again. Without a promise the menu closes at once.

In a table or a list put the menu into the row and add `row`. The button is then three dots, and the whole `tr` or `li` around it lights up with the menu.

```tsx
<tr>
  <td>#4827</td>
  <td>Aiko Tanaka</td>
  <td><MenuSoft row title="order #4827" items={items} /></td>
</tr>
```

The open menu lies above everything on the page, also above boxes that scroll. It opens upwards when there is no room below, and stays inside the window.

Your own colour: set `--ui-brand` on `<html>`, or on any element that also has `data-theme`. Dark: `data-theme="dark"`.

What each design needs beside `theme.css`:

| Design | Files |
| --- | --- |
| Nest | its own `.tsx` and `.css`, `block.tsx`, `block.css`, `shapes.ts`, `shared.tsx`, `shared.css` |
| Soft, Sheet, Two-tone | its own `.tsx` and `.css`, `list.tsx`, `list.css`, `shared.tsx`, `shared.css` |

`icons.tsx` holds the icons of the demo. The files that begin with `demo` or `check` are not needed in your project.

## Props

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `title` | `string` | required | What the menu belongs to, such as `order #4827`. A screen reader says it. |
| `items` | `MenuItem[]` | required | What can be done, see below. Without any the button is off and the menu stays closed. |
| `danger` | `MenuDanger` | none | The one that cannot be taken back. It stands apart at the end and asks first. |
| `label` | `string` | `More` | The word on the button. |
| `row` | `boolean` | `false` | Three dots, and the row lights up. |
| `disabled` | `boolean` | `false` | The button is off. |
| `open`, `defaultOpen` | `boolean` | `false` | Pass `open` to steer the menu yourself. |
| `onOpenChange` | `(open) => void` | none | When it wants to open or close. |
| `labels` | `Partial<MenuLabels>` | English | The words that the component writes itself, see below. |

An action:

| Prop | Type | What it does |
| --- | --- | --- |
| `label` | `string` | Required. |
| `onSelect` | `() => void` or `Promise` | What happens. |
| `done` | `string` | Stands beside the name when the promise has answered. Default: `Done`. |
| `icon` | `ReactNode` | Any icon that takes its colour from `currentColor`. Shown by Corner, Rail, Soft, Sheet and Two-tone. |
| `disabled` | `boolean` | It cannot be used now. It can still be reached with the keys, so that its `hint` can be read. |
| `hint` | `string` | A few words beside the name, such as why it cannot be used. |

`danger` takes the same, and `question` (required), `note` under the question (default: `This cannot be undone.`) and `keep`, the answer that leaves everything (default: `Leave it`).

## Words

`labels` takes `more`, `button` (what a screen reader says for the button; `{label}` and `{title}` are filled in), `note`, `keep`, `working`, `done` and `failed`.

## The open row

While the menu is open its row has the attribute `data-menu-row`: `block` for the six blocks, otherwise `soft`, `sheet` or `two-tone`. The six blocks and Sheet give the words of the row the right colour. If your row has a background or coloured words of its own, take them away there:

```css
.my-row:not([data-menu-row]) { background: var(--ui-card-2); }
```

Two-tone lights the first cell of the row and the rest in two colours.

## Keys

Enter, the space bar or the arrow down open the menu on its first action, the arrow up on its last. The arrows, Home, End and first letters walk through it; in Corner the arrows up and down go to the tile above and below. Escape leaves the question, then the menu. Tab closes it and goes on.

## What it cannot do

- Menus in menus, headings between the actions, or actions that are links.
- More than one action that asks first.
- Scroll. Nine actions with the question open are up to 545 px high. If there is less room both below and above, the menu runs out of the window and the page has to be scrolled.
- Show very long names whole in the six blocks: two lines, then dots, and the whole name under the mouse. Soft, Sheet and Two-tone grow with their words.
- Decide again between up and down while it is open.
- The corners inside the six blocks do not follow `--ui-radius`.
- It needs a browser with `popover`, `light-dark()` and relative colours: Chrome 123, Safari 17.5, Firefox 128 or newer. Tested on Linux in Chrome, in Firefox and in WebKit, the engine of Safari. Not tested in Safari itself.
