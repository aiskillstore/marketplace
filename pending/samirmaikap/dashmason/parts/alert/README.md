# Alert message

In this project: Soft, Sheet, Two-tone and Nest. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/alert

Four designs that tell what just happened, what is under way and what went wrong. Eight of them stand right where it happened: at the end of the row, or under the menu. The three everyday ones are a list. All take the same props, so you change the design by changing one import.

- `AlertNest`: the row is a case with the message in it. The case draws in until only the message is left.
- `AlertSoft`: soft blocks, each with a round sign.
- `AlertSheet`: all messages on one sheet. The newest comes forward.
- `AlertTwoTone`: the sign in a block of colour, joined to the words.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once. Soft, Sheet and Two-tone are a list that you put anywhere:

```tsx
import { AlertSoft } from './alert/soft';

<AlertSoft
  items={[{ id: 'label', tone: 'done', text: 'Shipping label created', action: 'Undo' }]}
  onAction={(item) => undo(item.id)}
  onClose={(item) => remove(item.id)}
/>;
```

The other eight go around your page. Put `AlertPlace` in the last cell of every row, around what the cell shows, and `AlertRoom` under your menu. A message finds its place by `about`.

```tsx
import { AlertSoft } from './alert/soft';
import { AlertPlace, AlertRoom } from './alert/page';

<AlertSoft
  items={[
    { id: 'label', about: '#4827', tone: 'done', text: 'Shipping label created', action: 'Undo' },
    { id: 'stock', about: 'Inventory', tone: 'open', text: '4 products are low on stock', action: 'See products' },
  ]}
  onAction={(item) => undo(item.id)}
  onClose={(item) => remove(item.id)}
>
  <nav>
    <a data-alert-about="Inventory" href="/inventory">Inventory</a>
    <AlertRoom />
  </nav>
  <table>
    <tbody>
      <tr>
        <td><b data-alert-about="#4827">#4827</b></td>
        <td>Aiko Tanaka</td>
        <td><AlertPlace about="#4827"><button type="button">Create label</button></AlertPlace></td>
      </tr>
    </tbody>
  </table>
</AlertSoft>;
```

Your own colour: set `--ui-brand` on `<html>`, or on any element that also has `data-theme`. Dark: `data-theme="dark"`.

What each design needs beside `theme.css`:

| Design | Files |
| --- | --- |
| Nest | `nest.tsx`, `nest.css`, `page.tsx`, `page.css`, `shapes.ts`, `shared.tsx` |
| Soft | `soft.tsx`, `soft.css`, `everyday.tsx`, `shared.tsx` |
| Sheet | `sheet.tsx`, `sheet.css`, `everyday.tsx`, `shared.tsx` |
| Two-tone | `two-tone.tsx`, `two-tone.css`, `everyday.tsx`, `shared.tsx` |

## Props

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `items` | `AlertItem[]` | required | The messages, the newest first. |
| `onAction` | `(item: AlertItem) => void` | none | Somebody pressed the button of a message. Do what it says and take the message out of `items`. |
| `onClose` | `(item: AlertItem) => void` | none | Somebody closed a message, or its time is over. Take it out of `items`. |
| `title` | `string` | `Messages` | The heading in Soft, Sheet and Two-tone, and the button of Pocket. |
| `labels` | `Partial<Labels>` | English | The words that the designs write themselves, see below. |
| `children` | `ReactNode` | none | Your page. Only for the first eight designs. |

`AlertPlace` takes `about`, the same words as in the message, and `children`, what the cell shows while there is no message. `AlertRoom` takes nothing.

## Props of one message

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `id` | `string` | required | Different in every message. |
| `tone` | `'open' \| 'now' \| 'done' \| 'bad'` | required | It needs a look, it is under way, it is finished, or it went wrong. |
| `text` | `string` | required | What happened, in a few words. |
| `action` | `string` | none | The words on its button, such as "Undo". Without them there is no button. |
| `about` | `string` | none | The row or the entry of the menu it belongs to. |
| `seconds` | `number` | by tone | How long it stays: 10 for `done` with a button and 5 without, 20 for `open`. `now` and `bad` stay until you take them away. Soft, Sheet and Two-tone keep every message until somebody closes it. |
| `icon` | `ReactNode` | by tone | Any icon that takes its colour from `currentColor`. Coin, Soft, Sheet and Two-tone show it. |

## From "under way" to "done"

Keep the `id` and change the rest. The message changes in its place, and its time begins again.

```tsx
setItems([{ id: 'label', about: '#4827', tone: 'now', text: 'Creating the label' }]);
await createLabel('#4827');
setItems([{ id: 'label', about: '#4827', tone: 'done', text: 'Shipping label created', action: 'Undo' }]);
```

## Words

`labels` replaces any of these.

```ts
{ none: 'No new messages', past: 'No messages yet',
  count: (count) => `${count} new`,
  about: (about) => `Message about ${about}`,
  close: (text) => `Close: ${text}`,
  key: (action) => `Press F8 for ${action}` }
```

## Good to know

- A message stands in its row while the row is in view. Otherwise it stands under the menu and says what it is about.
- Time stands still while you point at a message, stand in it with the keyboard, or look at another window.
- F8 goes to the button of the newest message, again to the one before. Escape closes the message you stand in. Afterwards you are back where you were.
- A button that comes up under the pointer takes no press for 0.6 seconds, so a double click never undoes what it just did.
- A screen reader hears every message once, and what went wrong at once.
- When the menu is full, the oldest message that needs nothing is closed. Pocket keeps the last five and shows them again.
- The last cell has to be at least 326 px wide, and the row at least 44 px high. Longer words take more lines, and the row grows with them.
- A row is a `<tr>`, a `<li>` or any element with `role="row"`, and its cells are directly in it. The room under the menu has to be directly in the menu, and the menu as high as the page.
- Pocket stands at the lower end when the menu is a column: `display: flex; flex-direction: column`.
- `icon(path)` in `shared.tsx` makes an icon of 24 by 24 from the path of an SVG.

## What it cannot do

- It does not keep the messages. They are in your state, and you take them out.
- The first eight designs are made for a page of 1024 px and more, with a menu at the side. On a phone use Soft, Sheet or Two-tone.
- Five messages that failed do not fit under a menu. Tell them in one: "5 payments failed".
- One text and one button for each message. No links in the text, no picture, no input.
