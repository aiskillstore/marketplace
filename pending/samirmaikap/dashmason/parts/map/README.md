# Map

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/map

Three designs for what happens where: orders, guests or customers on a map, or the round of a van through a town. All of them take the same props, so you change the design by changing one import.

- `MapSoft`: a list and a map with pins. The icon says how far an item is.
- `MapSheet`: list and map on one sheet. The larger the dot, the larger the value.
- `MapTwoTone`: the value stands on the map, joined to the name of its place.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { MapSoft } from './map/soft';

<MapSoft
  title="Orders by place"
  note="Sat 19 Dec"
  labels={{ count: (orders) => (orders === 1 ? '1 order' : `${orders} orders`) }}
  items={[
    { id: '#4827', label: 'Aiko Tanaka', value: 312.4, place: 'Seattle, WA', position: [47.61, -122.33], note: '4 items', state: { name: 'packed', tone: 'now' } },
    { id: '#4823', label: 'Carmen Duarte', value: 604.9, place: 'Miami, FL', position: [25.76, -80.19], note: '6 items', state: { name: 'packed', tone: 'now' } },
    { id: '#4825', label: 'Priya Raman', value: 42, place: 'Boston, MA', position: [42.36, -71.06], note: '1 item', state: { name: 'payment failed', tone: 'bad' } },
  ]}
/>;
```

Your own colour: set `--ui-brand` on `<html>`, or on any element that also has `data-theme`. Dark: `data-theme="dark"`.

What each design needs beside `theme.css`:

| Design | Files | Narrowest card |
| --- | --- | --- |
| Soft, Sheet, Two-tone | `<design>.tsx`, `<design>.css`, `everyday.tsx`, `everyday.css`, `everyday-layout.ts`, `data.ts`, `geometry.ts`, `hooks.ts`, `land.ts`, `spots.ts` | 340 px |

The base is `card.tsx`, `card.css`, `data.ts`, `geometry.ts`, `hooks.ts`, `land.ts`, `placing.ts`, `spots.ts` and `use-map.ts`. `icons.tsx` holds the icons of the demo. The files that begin with `demo` or `check` are not needed in your project.

## Props

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `title` | `string` | required | The heading, such as "Orders by place". |
| `items` | `MapItem[]` | required | Everything that has a place, see below. Items of one place are drawn as one: less than 2 miles apart, or less than a hundredth of the land when it is smaller, such as one city. |
| `note` | `string` | none | Words after the number of items, such as "Sat 19 Dec". |
| `land` | `Land` | the United States | The country, see below. |
| `selected` | `string \| null` | none | The `place` that is picked, or the `id` of a stop. With it you steer the map from outside. |
| `defaultSelected` | `string \| null` | the highest value, or the next stop | What is picked at the beginning. `null` for nothing. |
| `onSelect` | `(selected: string \| null) => void` | none | Is told what was picked, and `null` when it was let go. |
| `format` | `'money' \| 'number'` | `money` | How values are written. |
| `currency` | `string` | `USD` | Three letters. |
| `locale` | `string` | `en-US` | The language and habits for numbers and times. |
| `unit` | `'mile' \| 'kilometer'` | `mile` | How distances are written. |
| `timeZone` | `string` | `UTC` | The zone for times that end in `Z` or an offset. Other times are shown as you write them. |
| `labels` | `Partial<MapLabels>` | English | Every word the map adds to yours. `defaultLabels` in `data.ts` lists them all. |

### One item

| Field | Type | What it does |
| --- | --- | --- |
| `id` | `string` | Different for every item, such as "#4827". A screen reader says it. |
| `label` | `string` | Who or what it is. |
| `value` | `number` | Its value. |
| `place` | `string` | Such as "Seattle, WA". On the map stands what comes before the comma. |
| `position` | `[latitude, longitude]` | Left out when the place is not known. Then it stands beside the map, with a sign and words. |
| `note` | `string` | A few more words, such as "4 items". |
| `state` | `{ name, tone, icon }` | How far it is. `tone` is `open`, `now`, `done` or `bad`. `icon` is for Soft, Sheet and Two-tone, and takes its colour from `currentColor`. |

### `reach`

`from` is your warehouse. `radius` is how far the first area goes, in miles; the second goes twice as far, and the third takes the rest. `areas` names the three: `[{ name: '1 day', note: 'takes 1 day' }, …]`.

### `route`

`title`, `place` and `base` are words: the heading, the town, and where the round begins and ends. `start`, `end` and `now` are ISO times. `stops` come in the order in which they are visited, each with `id`, `label`, `time` and, if there are any, `planned`, `note`, `done`. `path` is the way to a stop, corner by corner, from the stop before it. `back` is the way from the last stop to the base, and `position` is where the van is now.

### `land`

`outline` is the edge of the country as a list of latitudes and longitudes. 15 corners are enough, 120 look good. `regions` are the books of Shelf from west to east, at most four; all but the last say at which longitude they end. `towns` hold the water of the towns you know, for Lens, Dial and Straight. A town that is not in there has streets only.

`land.ts` holds the United States without Alaska and Hawaii, with the water of Chicago and Miami. For another country, a region or one city set down your own:

```tsx
const land: Land = { outline: [[53.66, 9.92], [53.67, 10.02], [53.62, 10.12], [53.55, 10.14], [53.48, 10.08], [53.47, 9.95], [53.52, 9.85], [53.6, 9.84]] };

<MapSoft land={land} items={vans} title="Parcels by van" />;
```

## Good to know

- Press a place to pick it, and again to let it go. With the keys: Tab to the places, arrows to the next one, Home and End, plus and minus for nearer and further, Escape to go back.
- Places that would lie on each other become one with a number. Press it, and the map comes so near that they part.
- A name that finds no room on the map stays away. Point at its mark or pick it, and it is there. A screen reader has all of them in every design.
- In Soft, Sheet and Two-tone you can pull the map when it is near.
- In Reach and Shelf you can leave an area out: press its name or its sum.
- An item with `tone: 'bad'` stands in the heading, or on top of the list. Colour never says it alone.
- A tall, narrow country needs regions of its own for Shelf, two or three. The four of the standard cut would be too narrow for their sums.
- The maps are client components and are drawn on the server too, at the size of a card of 1100 px.

## What it cannot do

- It is a drawing, not a street map. It loads nothing. The streets of a town are an even grid and not the real ones, so nobody can find the way with it.
- It shows one country, up to about the size of the United States. The world does not fit on its flat paper.
- An outline is one closed line. Islands that belong to a country are left out.
- About 30 places can be read, more become numbers. For hundreds of places use a table beside it.
- A value below zero is drawn like zero.
- No loading state. Show your own placeholder until the items are there.
- It needs a browser with `light-dark()`, relative colours and container queries: Chrome 123, Safari 17.5, Firefox 128 or newer.
