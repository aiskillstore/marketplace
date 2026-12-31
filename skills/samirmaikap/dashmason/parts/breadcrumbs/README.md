# Breadcrumbs

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/breadcrumbs

Three designs for the path that shows where a page is. All of them take the same props, so you change the design by changing one import.

Two are a page header that also holds the pages before and after this one:


Four are a whole page header: the path and the title in one drawing, with room for a button.


Two are a small coloured path:


Three are quiet:

- `BreadcrumbsSoft`: every page is a soft block, the open one is outlined.
- `BreadcrumbsSheet`: one strip, and the open page comes forward at its end.
- `BreadcrumbsTwoTone`: the way there in one block, the open page in the other.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { BreadcrumbsSoft } from './breadcrumbs/soft';

<BreadcrumbsSoft
  items={[
    { label: 'Home', href: '/', icon: <HomeIcon /> },
    { label: 'Orders', href: '/orders', icon: <OrdersIcon />, count: 142 },
    { label: '#4827', href: '/orders/4827' },
  ]}
  title="Order #4827"
  note="Aiko Tanaka, $312.40"
>
  <button>Create shipping label</button>
</BreadcrumbsSoft>;
```

The path is as wide as the element around it. Pages that have no room go behind a button such as "3 more"; the open page and the one above it always stay.

Links are real links. With a router, pass `onNavigate={(href) => router.push(href)}`; a click with Ctrl, Cmd or Shift still opens a new tab.

Your own colour: set `--ui-brand` on `<html>`, or on any element that also has `data-theme`. Dark: `data-theme="dark"`.

Grip and Narrow show more of the page. Give them its neighbours, a value and a few facts:

```tsx
import { BreadcrumbsSoft } from './breadcrumbs/soft';

<BreadcrumbsSoft
  items={[{ label: 'Home', href: '/', icon: <HomeIcon /> }, { label: 'Orders', href: '/orders', count: 142 }, { label: 'To fulfil', href: '/orders?state=open', count: 23 }, { label: '#4827', href: '/orders/4827' }]}
  title="Order #4827"
  note="Aiko Tanaka"
  value="$312.40"
  facts={[{ label: 'Items', value: '4' }, { label: 'Paid', value: 'Card ending 0418' }, { label: 'Ship to', value: 'Seattle, WA' }]}
  before={{ label: '#4826', href: '/orders/4826', note: 'Samuel Osei', value: '$158.75' }}
  after={{ label: '#4828', href: '/orders/4828', note: 'Tomás Reyes', value: '$249.00' }}
>
  <button>Create shipping label</button>
</BreadcrumbsSoft>;
```

A plain `button` in them gets the dark round look with the arrow. Give it a class of its own, and it keeps the look you gave it.

What each design needs beside `theme.css`:

| Design | Files |
| --- | --- |
| Soft, Sheet, Two-tone | its own `.tsx` and `.css`, `everyday.css`, `line.tsx`, `line.css`, `shared.tsx`, `shared.css` |

`icons.tsx` holds the icons of the demo: `lineIcons` for the page headers, `boldIcons` for Soft, Sheet and Two-tone. The files that begin with `demo` or `check` are not needed in your project.

## Props

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `items` | `Crumb[]` | required | The pages from the first one down to the open page, which comes last. |
| `title` | `string` | none | The name of the page in large letters, as an `h1`. Without it the page headers show the last label, and the other five the path alone. |
| `note` | `string` | none | A line under the title. |
| `value` | `string` | none | A sum or another short value at the end of that line. |
| `facts` | `{ label, value }[]` | none | Two or three facts under it. Shown by Grip and Narrow. |
| `children` | `ReactNode` | none | Beside the title or below it, such as a button. |
| `before`, `after` | `{ label, href, icon, note, value }` or a list of them | none | The pages before and after this one in its list. Shown by Window, Grip and Narrow; `note` and `value` are two short lines under the name in Grip and Narrow. In a list the nearest page comes first: at the end of your list Grip shows two on one side. Window leaves the place of a missing one empty. |
| `onNavigate` | `(href) => void` | none | For a router. With it a plain click no longer loads a page. |
| `locale` | `string` | `en-US` | How a count is written. |
| `labels` | `Partial<BreadcrumbsLabels>` | English | The words that the path writes itself, see below. |

A page in `items`:

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `label` | `string` | required | The name. A name that is too long ends in dots, and is shown whole under the mouse. |
| `href` | `string` | required | The address. No two pages may have the same one. |
| `icon` | `ReactNode` | none | Any icon that takes its colour from `currentColor`. Window and Drawers show none. |
| `count` | `number \| string` | none | How many things are on that page. Shown by the page headers while there is room. |
| `beside` | `{ label, href }[]` | none | The pages on the same level, this one included. Drawers shows them in a list. |

## Words

```ts
{ path: 'Where you are', more: '{count} more', morePages: '{count} more pages',
  beside: 'Pages beside {page}', before: 'Before this one: {page}', after: 'After this one: {page}',
  rest: '{count} more in {page}' }
```

`{count}` and `{page}` are filled in.

## Keys

Tab goes from page to page. On a button with a list, Enter or the arrow down opens it; the arrows, Home and End walk through it, and Escape closes it.

## What it cannot do

- The six page headers show at most three pages above the open one and a button for the rest. Sunrise, Slide, Bend and Shelf are 120 to about 340 px high, the least in a wide place.
- Grip and Narrow are tall: 324 and 284 px in a wide place, up to about 440 and 520 px at 300 px. Under about 770 px the neighbours of Grip lie in the lower corners, and under 882 px Narrow stands upright.
- Grip and Narrow slide to the next page when `items` and its neighbours change while the header stays. With reduced motion, or when the page loads anew, it is there at once.
- The page headers are drawn to their measured size. The server assumes a place 720 px wide, and the browser draws them again as soon as it has measured.
- In a very narrow place the first page of Slide and Bend is its icon alone. Without an icon its name stays, and takes more room.
- The corners of the page headers do not follow `--ui-radius`.
- The list behind a button opens downwards only.
