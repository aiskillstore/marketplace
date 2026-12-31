# Header

In this project: Soft, Sheet, Two-tone and Nest. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/header

Four designs for the top of a page: its name, a search, what needs attention, the person, and one main button. All take the same props, so you change the design by changing one import.

- `HeaderNest`: one case with a place for everything. Open one and the case grows round it.
- `HeaderSoft`: soft blocks with round icons.
- `HeaderSheet`: one sheet for the whole bar. What you open comes forward.
- `HeaderTwoTone`: two blocks of colour, joined: the bell and its count, a name and its number.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { HeaderSoft } from './header/soft';

<HeaderSoft
  title="Orders"
  note="Updated 2 min ago"
  search={{ placeholder: 'Search orders', value, onChange: setValue, results }}
  notice={{ count: 4, label: 'low stock', items: [{ label: 'Walnut serving board', value: 3, href: '/products/board' }] }}
  user={{ name: 'Mira Okafor', note: 'Owner', items: [{ label: 'Profile', href: '/me' }, { label: 'Sign out', onClick: signOut }] }}
  action={{ label: 'New order', href: '/orders/new' }}
>
  <YourPage />
</HeaderSoft>;
```

Your own colour: set `--ui-brand` on `<html>`, or on any element that also has `data-theme`. Dark: `data-theme="dark"`.

What each design needs beside `theme.css`:

| Design | Files |
| --- | --- |
| Nest | `nest.tsx`, `nest.css`, `bar.tsx`, `bar.css`, `shared.tsx` |
| Soft | `soft.tsx`, `soft.css`, `card.tsx`, `card.css`, `shared.tsx` |
| Sheet | `sheet.tsx`, `sheet.css`, `card.tsx`, `card.css`, `shared.tsx` |
| Two-tone | `two-tone.tsx`, `two-tone.css`, `card.tsx`, `card.css`, `shared.tsx` |

`icons.tsx` holds the two signs of the main button and the drawn person of the demo. The files that begin with `demo` or `check` are not needed in your project.

## Props

Only `title` is required. What you leave out is not drawn.

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `title` | `string` | required | The name of the page. It is the `<h1>`. |
| `note` | `string` | none | A short line beside it, such as "Updated 2 min ago". |
| `back` | `{ label, href, onClick? }` | none | The way back to the page above this one. `label` is the name of that page. |
| `search` | `HeaderSearch` | none | The search field and what it found, see below. |
| `notice` | `HeaderNotice` | none | What needs attention, see below. |
| `user` | `HeaderUser` | none | The person and their menu, see below. |
| `action` | `HeaderItem & { short?, icon? }` | none | The one thing to do on this page. `short` takes the place of `label` where there is little room. `icon` is a sign that takes its colour from `currentColor`. Pocket draws a plus if there is none, and Nest, Fuse, Headline and Rise show the words only. |
| `open`, `defaultOpen`, `onOpenChange` | `'search' \| 'notice' \| 'user' \| null` | `null` | What is open. Leave out `open` and the header keeps it itself. |
| `locale` | `string` | `en-US` | The language and habits for numbers and money. |
| `currency` | `string` | `USD` | The currency of a result with a number as its `value`. |
| `labels` | `Partial<HeaderLabels>` | English | The words that the header writes itself, see below. |
| `children` | `ReactNode` | none | The page. What opens lies over it. In Tiles, Pocket, Rise, Soft, Sheet and Two-tone it stands on the card of the header. In Slide, Nest, Fuse and Headline you bring your own. |

An item is `{ label, href?, onClick? }`: a link with `href`, otherwise a button.

| `search` | Type | What it does |
| --- | --- | --- |
| `placeholder` | `string` | The words in the empty field. They are also its name for a screen reader. |
| `value`, `defaultValue`, `onChange` | `string` | The words in the field. Leave out `value` and the header keeps them itself. |
| `results` | item with `code?`, `value?` | What matches. An empty list says that nothing does. Leave it out while you are still looking. A number in `value` is written as money. |
| `onSubmit` | `(value) => void` | Enter was pressed and there is no result to open. |

| `notice` | Type | What it does |
| --- | --- | --- |
| `count`, `label` | `number`, `string` | "4" and "low stock". Soft, Sheet and Two-tone show a bell and the number, and say the words to a screen reader. |
| `items` | item with `value?`, required | The list that opens. A number in `value` is written as "2 left", a string as it is. |
| `emptyText` | `string` | What stands there when `count` is 0, such as "All in stock". |

| `user` | Type | What it does |
| --- | --- | --- |
| `name`, `note` | `string` | The person, and a line about them such as "Owner". |
| `picture` | address or element | Without it the header writes the initials. Nest, Fuse, Headline and Rise have no picture. |
| `items` | items, required | The menu of the person. |

## Words

`labels` replaces any of these. The names in brackets are filled in for you.

```ts
{ search: 'Search', back: 'Back to {page}', left: '{count} left', found: '{count} found',
  more: '{count} more. Keep typing', noResult: 'Nothing found', noNotice: 'Nothing to look at' }
```

## Good to know

- You find, the header shows: give it `results` for the words in the field. It opens the list by itself. The arrow keys choose, Enter opens the chosen one, Escape closes.
- The list of results has up to eight lines, five in Soft, Sheet and Two-tone. After that a line says how many more there are.
- When there is little room the header lets go of one thing after the other: the note, the words beside the count, the name of the person, the field (a lens stays and opens it). Only then does a long title end in dots. The whole title is there when the mouse rests on it.
- In Tiles, Pocket and Rise the page and its name are one shape, so give the header the page as `children`. Without it the name is a tile, a card in its pocket, or a card of its own.
- In Pocket you see what lies behind the header round the name, the person and the sign. If that is not `--ui-page`, set `--header-ground` to its colour.
- In Slide, Tiles and Pocket a notice with a number as its `value` gets one small mark for each one left, up to five.
- The header scrolls away with the page. To keep it in place give the `<header>` a `position: sticky` in your own stylesheet.

## What it cannot do

- Slide, Tiles, Pocket, Nest, Fuse, Headline and Rise need at least 648 px. For a phone use Soft, Sheet or Two-tone, which fit from 340 px.
- One list of results, without groups. No list of earlier searches.
- Links are plain `<a>` elements. With a router they load the whole page, unless your router catches links by itself. `onClick` gets the event, so you can call `event.preventDefault()` and go there yourself.
- No loading sign while you look. Leave `results` out until you have them.
- It needs a browser with `light-dark()`, container queries and nested CSS: Chrome 123, Safari 17.5, Firefox 128 or newer.
