# What hangs on what

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/network

One part in the middle, what comes into it, what hangs on it, and what hangs on that: orders between the shop and the label printer, bookings, requests to a server. One look says what stands still and who waits for it. Three designs with the same props, so you swap one for another by changing the import.

## Use it

```tsx
import '../theme.css';
import { NetworkSoft } from './soft';

<NetworkSoft
  title="Where orders run, today"
  parts={[
    { id: 'store', label: 'Online store' },
    { id: 'orders', label: 'Orders' },
    { id: 'labels', label: 'Labels', called: 'the label printer', stoppedFor: 12 },
    { id: 'delivery', label: 'Delivery', called: 'delivery' },
  ]}
  links={[
    { from: 'store', to: 'orders', value: 142 },
    { from: 'orders', to: 'labels', value: 119 },
    { from: 'labels', to: 'delivery', value: 119 },
  ]}
/>
```

The card says "The label printer stands still. For 12 minutes. Only delivery waits for it." Without `stoppedFor` it says "Everything is running. Nothing waits."

Copy the files of the design you want, and with every design `shared.tsx`, `shared.css`, `data.ts` and `measure.ts`:

| Design | What it is | Its files |
| --- | --- | --- |
| `NetworkSoft` | Soft boxes, and wide bands between them. | `soft.*`, `everyday.*` |
| `NetworkSheet` | Every column is one sheet with thin lines. The part you press comes forward. | `sheet.*`, `everyday.*` |
| `NetworkTwoTone` | Every name in its own block, joined to its value. | `two-tone.*`, `everyday.*` |

`name.*` is a `.tsx` and a `.css`. Take the icons from a package of your choice.

The card is as wide as the box you put it in, from 340 px up. Under 700 px Load moves closer together, and Hollow and Bell turn and run from top to bottom. Set `--ui-brand` on the same element as `data-theme`, or on `:root`, and every colour follows.

## Props

| Prop | What it is | Without it |
| --- | --- | --- |
| `title` | What is seen here, such as `"Where orders run, today"`. Also part of the name of the card for screen readers. | required |
| `parts` | The parts: `{ id, label, called?, stoppedFor?, icon? }`. `called` is the name inside a sentence, such as `"the label printer"`. `stoppedFor` is for how many minutes the part has been standing still. Only Soft and Sheet show the icon. | required |
| `links` | Who hangs on whom: `{ from, to, value }`, with the ids of two parts and how much goes from one to the other. | required |
| `format` | `'number'` or `'money'`. | `'number'` |
| `currency` | Three letters, such as `'EUR'`. Only for money. | `'USD'` |
| `locale` | How numbers and times are written, such as `'de-DE'`. | `'en-US'` |
| `selected` | The `id` of the part that stays pressed, or `null`. Then you decide, and `onSelect` tells you what was pressed. | the card keeps it by itself |
| `defaultSelected` | The part that is pressed at the beginning. | none |
| `onSelect` | A part was pressed: its `id`, or `null` for the way back to the whole. | |
| `labels` | Your own words, see below. | English |

You do not say which part is in the middle, who waits, or how large a part is. The card reads all of it from the links. The part with the most links is the middle. A part is as large as all that comes into it, and one with nothing before it as large as the most it gives. A part waits when everything before it stands still or waits.

`labels` takes any word of `defaultLabels` in `data.ts`, with its places in braces: `stopped: '{parts} steht still'`, `since: 'Seit {time}.'`, `onlyWaits: 'Nur {parts} wartet darauf.'`. The time itself comes from `locale`.

A press on a part, on its body or on its words, says at the top how much goes through it, how long it has been standing still, and what is before and after it. All that has nothing to do with it turns pale. A second press or Escape goes back. Tab goes to the card once, the arrow keys, Home and End go from part to part. Screen readers hear every part with its value and its state.

## What it cannot do

- Any network. It draws one part in the middle, what comes into it, what hangs on it, and what hangs on that. A loop, a longer chain, or a part behind the middle that needs two others is not drawn. The card then says "This cannot be drawn" and why, in English, for the one who builds the page.
- Two states only: a part runs or stands still. Slow or half broken has no picture.
- Many parts. Up to about six on each side it is easy to read. With more, names in Load, Hollow and Bell go to the list under the drawing.
- What has no room in the drawing stands in that list with its name and value. A part with the value 0 has no body and stands only there.
- Values are written short (`12.8M`) where the full one has no room. At the top it is always in full, once the part is pressed.
- In Bell, a difference of less than 6 px between a part and what hangs on it is not drawn. Bands in Soft, Sheet and Two-tone are at least 2 px thick.
- While nothing has come in, all parts are drawn alike and pale, and the card says "Nothing has come in yet".
- Load, Hollow and Bell are drawn for a width of 340 px on the server, and for the real one as soon as the page is awake.
- Links to press, loading states, or a clock: `stoppedFor` does not count on by itself.
- Old browsers. It needs `light-dark()`, `color-mix()`, colours with `from`, `:has()` and container queries. Tested in Chrome on Linux. Not tested in Firefox or Safari.
