# Side menu

In this project: Soft, Sheet, Two-tone and Nest. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/side-menu

Four designs for the menu at the side of a dashboard. All take the same props, so you change the design by changing one import.

In six of them menu and page are one drawing: the open page and its row in the menu are one light shape.

- `SideMenuNest`: one case with everything inside. A group shares a compartment.

Three are a white card with the menu on the left and the page on the right:

- `SideMenuSoft`: quiet names with round icons. The open page is a white block.
- `SideMenuSheet`: menu and page are one sheet. The open page comes forward.
- `SideMenuTwoTone`: the icon in a block of colour, joined to the name.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { SideMenuNest } from './side-menu/nest';

<div style={{ height: '100dvh', padding: 12, boxSizing: 'border-box' }}>
  <SideMenuNest
    brand={{ name: 'Fernway Supply' }}
    user={{ name: 'Mira Okafor', note: 'Owner' }}
    current="/orders"
    groups={[
      { items: [{ label: 'Home', href: '/', icon: <HomeIcon /> }] },
      { label: 'Selling', items: [{ label: 'Orders', href: '/orders', icon: <OrdersIcon />, badge: 23, badgeLabel: 'to fulfil' }] },
    ]}
  >
    <YourPage />
  </SideMenuNest>
</div>;
```

The menu is as high as the element around it, so give that one a height. The page scrolls inside its own place. Without `children` you get the menu alone.

Links are real links. With a router, pass `onNavigate={(href) => router.push(href)}` and hand the open address back in `current`; a click with Ctrl, Cmd or Shift still opens a new tab.

Your own colour: set `--ui-brand` on `<html>`, or on any element that also has `data-theme`. Dark: `data-theme="dark"`.

What each design needs beside `theme.css`:

| Design | Files |
| --- | --- |
| Nest | its own `.tsx` and `.css`, `frame.tsx`, `frame.css`, `shared.tsx`, `shared.css` |
| Soft, Sheet, Two-tone | its own `.tsx` and `.css`, `everyday.tsx`, `everyday.css`, `shared.tsx`, `shared.css` |

`icons.tsx` holds the icons of the demo: `lineIcons` for the first six, `boldIcons` for the other three. The files that begin with `demo` or `check` are not needed in your project.

## Props of the menu

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `brand` | `{ name, short?, logo? }` | required | Your shop or company. `short` replaces the first letters of the name, `logo` replaces the letters. |
| `groups` | `MenuGroup[]` | required | The pages, in order. Pages that belong together stand in one group. |
| `current` | `string` | none | The `href` of the open page, when your router keeps it. |
| `defaultCurrent` | `string` | none | The `href` that is open at the start, when the menu keeps it by itself. |
| `onNavigate` | `(href) => void` | none | For a router. With it a plain click no longer loads a page. |
| `user` | `{ name, short?, picture?, note? }` | none | Who is signed in. `picture` is an address, `note` a second line that Soft, Sheet and Two-tone show. |
| `folded` | `boolean` | none | Folded in, the menu shows its icons only. Use it when you keep that yourself. |
| `defaultFolded` | `boolean` | `false` | Folded in at the start, when the menu keeps it by itself. |
| `onFoldedChange` | `(folded) => void` | none | Called when somebody presses the button. |
| `locale` | `string` | `en-US` | How the number in a badge is written. |
| `labels` | `Partial<SideMenuLabels>` | English | The words that the menu writes itself, see below. |
| `children` | `ReactNode` | none | The page. |

## Props of a group and a page

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `label` (group) | `string` | none | The name of the group. Only a screen reader says it. |
| `items` (group) | `MenuItem[]` | required | Its pages. |
| `label` | `string` | required | The name of the page. A name that is too long ends in dots and is shown whole under the mouse. |
| `href` | `string` | required | Its address. No two pages may have the same one. |
| `icon` | `ReactNode` | required | Any icon that takes its colour from `currentColor`. |
| `badge` | `number \| string` | none | What waits there. A zero is not shown. Folded in, more than 99 is written as 99+ and a word becomes a dot. |
| `badgeLabel` | `string` | none | What the badge counts, such as "to fulfil". Only a screen reader says it. |

## Words

```ts
{ menu: 'Pages', fold: 'Fold in', unfold: 'Fold out',
  folded: 'Menu folded in', unfolded: 'Menu folded out' }
```

## What it cannot do

- There is one level of pages. A page cannot have pages below it.
- The first six have no form for a phone. Below about 600 px, start them with `folded`, or use Soft, Sheet or Two-tone: at 460 px and less those show the menu alone until it is folded in, and then the page beside the icons.
- Waves is drawn to its measured size. Until the browser has measured, the server assumes a menu 232 px wide and 900 px high.
- The menu does not remember by itself whether it was folded in. Keep that in `onFoldedChange`.
- The water of Waves glides to another page only in browsers that can move a drawn path. In the others it is there at once.
