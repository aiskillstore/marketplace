# Tabs

In this project: Soft, Sheet, Two-tone and Nest. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/tabs

Four designs for a card with tabs. All take the same props, so you change the design by changing one import.

- `TabsNest`: one case with everything inside. The tab you pick opens into the big compartment.
- `TabsSoft`: soft blocks with the count in a round disc.
- `TabsSheet`: tabs and page are one sheet. The open tab comes forward.
- `TabsTwoTone`: the name in a block of colour, joined to its count.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { TabsSoft } from './tabs/soft';

<TabsSoft
  title="Orders"
  note="Updated 2 min ago"
  items={[
    { value: 'all', label: 'All', count: 142, content: <OrderList /> },
    { value: 'unpaid', label: 'Unpaid', count: 3, content: <OrderList only="unpaid" /> },
    { value: 'archived', label: 'Archived', count: 0, emptyText: 'Nothing archived' },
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
| `items` | `TabItem[]` | required | The tabs, in order. |
| `note` | `string` | none | A short line beside the heading. |
| `label` | `string` | the title | The name of the row of tabs for a screen reader. |
| `value` | `string` | none | The open tab, when you keep it yourself. Then change it in `onChange`. |
| `defaultValue` | `string` | the first tab | The tab that is open at the start. |
| `onChange` | `(value: string) => void` | none | Called with the `value` of the tab that somebody opens. |
| `locale` | `string` | `en-US` | How counts are written. |
| `labels` | `{ empty?: string }` | `Nothing here` | The words for a page without content and for a card without tabs. |

## Props of one tab

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `value` | `string` | required | What `value` and `onChange` call this tab. |
| `label` | `string` | required | The name on the tab. |
| `count` | `number` | none | How many things the page holds. A tab with 0 turns pale. |
| `icon` | `ReactNode` | none | Any icon that takes its colour from `currentColor`. Stage, Tiles and a narrow Arc show it. |
| `content` | `ReactNode` | none | The page behind the tab. |
| `emptyText` | `string` | `labels.empty` | Words in place of the page when there is no `content`. |

## How much room a card needs

| Design | Narrowest card with five tabs | Most tabs |
| --- | --- | --- |
| Nest | 640 px, with three tabs 480 px | 7 at 800 px |
| Soft, Sheet, Two-tone | 340 px, the row scrolls sideways | any number |

## Good to know

- With the keyboard: Tab to the row, the left and right arrow keys, Home and End to move, Tab again to reach the page. Where the tabs stand under each other (Index, and Stage on a narrow card) up and down work too.
- All pages are rendered, and the card is as high as the tallest one. So nothing under the card moves when somebody opens another tab. For a page that is slow to make, give it content only when its `value` is open.
- Rows of a list stand well without any styles of yours, because a page sets a line height of 30 to 36 px. Give running text a line height of its own.
- A name that does not fit ends in dots, and pointing at it shows the whole name. Soft, Sheet and Two-tone always show the whole name.
- The ten drawn designs leave out a count of 0 and shorten a count from 1,000 on, such as 1.3K. Soft, Sheet and Two-tone write it in full.
- Colour never says something alone: the open tab and its page are one shape, and a tab with nothing in it has no count or a 0.
- The card is drawn on the server for a width of 640 px, and drawn again for the real width before you see it move. It can also start hidden.

## What it cannot do

- No tab that is switched off, and none that somebody can close or drag.
- No link in the address of the page. Keep the open tab there yourself with `value` and `onChange`.
- The page of Wheel is as high as the wheel. About eight rows fit on a card of 640 px, more of them scroll.
- Arc is made for three tabs or more. One or two look plain in it.
- Pocket has room for about four signs in a count. Long short forms, such as "1,3 Mio." in German, are too wide for its ball.
- It needs a browser with `light-dark()`, relative colours and `:has()`: Chrome 123, Safari 17.5, Firefox 128 or newer. Where a browser cannot slide a path, the shapes change at once.
