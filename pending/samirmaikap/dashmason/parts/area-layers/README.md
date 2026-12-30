# Areas on each other

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/area-layers

How parts build a whole over time: revenue by channel, guests by booking route, subscriptions by plan. Three designs with the same props, so you swap one for another by changing the import.

## Use it

```tsx
import '../theme.css';
import { AreaLayersSoft } from './soft';

<AreaLayersSoft
  title="Revenue by channel"
  format="money" currency="USD" locale="en-US"
  series={[
    { name: 'Online store', points: [{ x: '2026-01', y: 107360 }, { x: '2026-02', y: 101905 }, { x: '2026-03', y: 116427 }] },
    { name: 'Wholesale', points: [{ x: '2026-01', y: 75152 }, { x: '2026-02', y: 69387 }, { x: '2026-03', y: 77101 }] },
  ]}
/>
```

The first series is the lowest layer. Every `y` is the amount of that time alone, not added up. Copy the files of the design you want, and with every design `data.ts`:

| Design | What it is | Its files |
| --- | --- | --- |
| `AreaLayersSoft` | Soft waves with a ring at the time you are on, and a list of the layers. | `soft.tsx`, `soft.css`, `shared.*`, `bands.ts` |
| `AreaLayersSheet` | One sheet, and the chosen time is a strip that comes forward. | `sheet.tsx`, `sheet.css`, `shared.*`, `bands.ts` |
| `AreaLayersTwoTone` | The name of every layer in the colour of its area, joined to its amount. | `two-tone.tsx`, `two-tone.css`, `shared.*`, `bands.ts` |

`layers.*` and `shared.*` are a `.tsx` and a `.css` file each.

The card is as wide as the box you put it in, from 340 px up. Loaf looks best from 640 px. Set `--ui-brand` on the same element as `data-theme`, or on `:root`, and every colour follows.

## Props

| Prop | What it is | Without it |
| --- | --- | --- |
| `title` | The heading, also the name of the card for screen readers. | required |
| `series` | The layers, the lowest first: `{ name, points: [{ x, y }], icon }`. `x` is an ISO date or time, `y` the amount, or `null` where it is not known. `icon` shows in Soft, Sheet and Two-tone. | required |
| `span` | The time all points stand for, in your words, such as `'Jan to 19 Dec'`. | the first and the last time |
| `hint` | A line under the total, such as `'Up 8% on last year'`. | `span` |
| `format` | `'money'` or `'number'`. | `'number'` |
| `currency` | Three letters, such as `'EUR'`. Only for money. | `'USD'` |
| `locale` | How numbers and times are written, such as `'de-DE'`. | `'en-US'` |
| `timeZone` | The zone for times that end in `Z` or an offset. Other times are shown as you write them. | `'UTC'` |
| `height` | Pixels. Of the whole card in Fall and Loaf, which grow if the words need more. The least height of the drawing in the other three. | 524, 486 and 200 |
| `labels` | Your own words, any of: `empty`, `stretch`, `of`, `noData`, `time`, `total`, `layers`. `{from}` and `{to}` stand for times, `{name}` and `{span}` for the pressed layer, `{title}` for the title. | English |

Cents show only if one of the amounts has some.

In every design you press a layer to see it alone, and press it again or press Escape for the whole. The arrow keys, Home and End walk through the layers. In Soft, Sheet and Two-tone you also point at a time, tap it, or walk there with the arrow keys. Screen readers get all numbers as a table.

## What it cannot do

- Losses in Fall and Loaf: a layer cannot be thinner than nothing, so an amount below zero has no thickness there, only its number. In the other three it hangs under the zero line.
- More than five colours. The sixth layer has the colour of the first again.
- A name on every layer of Fall and Loaf. Where a layer is too thin for its name, the name stands beside or above the drawing with the colour of its layer.
- Times that are not evenly spread: every time gets the same room, whatever lies between them.
- More than about 60 times in Fall and Loaf. They are drawn, but the edges get rough.
- A scale in Fall and Loaf. Fall writes the amounts beside the drawing instead.
- Reading one time in Loaf. It shows how the whole is built; take one of the others for single amounts.
- Zooming, scrolling, or picking a range of time.
- Loading or error states.
- Two points of a layer at the same time: the last one counts. Points with a time that cannot be read are left out.
- Old browsers. It needs `light-dark()`, container queries and relative colours. Tested in Chrome on Linux only.
- Text from right to left inside the drawing: time always runs from left to right, in Fall from the top down.
