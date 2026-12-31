# File viewer

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/viewer

Three designs for a file that somebody reads and signs, such as an agreement or an order. They turn pages, come nearer, search, and take a name that is drawn or typed. All take the same props, so you change the design by changing one import.

- `ViewerSoft`: the place you are at stands out on a card of its own. A deep tick means signed.
- `ViewerSheet`: small pages, the page and your places lie on one sheet.
- `ViewerTwoTone`: every place is joined to what stands in it: nothing yet, or your name.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { ViewerSoft } from './viewer/soft';

<ViewerSoft
  title="Wholesale agreement"
  label="#4823"
  pages={[
    { title: 'Prices', blocks: [{ items: [{ label: 'Stoneware mug, oat', value: 18 }] }], place: 'initials' },
    { title: 'Signatures', blocks: [{ label: 'What you sign', text: 'You have read all pages and you agree with them.' }], place: 'name' },
  ]}
  me="Mira Okafor"
  other={{ name: 'Carmen Duarte' }}
  onChange={(answer) => save(answer)}
/>;
```

Your own colour: set `--ui-brand` on `<html>`, or on any element that also has `data-theme`. Dark: `data-theme="dark"`.

What each design needs beside `theme.css`:

| Design | Files |
| --- | --- |
| Soft | `soft.tsx`, `soft.css`, `everyday.tsx`, `everyday.css`, `shared.tsx`, `shared.css`, `search.ts` |
| Sheet | `sheet.tsx`, `sheet.css`, `everyday.tsx`, `everyday.css`, `shared.tsx`, `shared.css`, `search.ts` |
| Two-tone | `two-tone.tsx`, `two-tone.css`, `everyday.tsx`, `everyday.css`, `shared.tsx`, `shared.css`, `search.ts` |

## Props

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `title` | `string` | required | The name of the file. |
| `label` | `string` | none | What it is about, beside the name of the other one. The three everyday designs do not show it. |
| `pages` | `ViewerPage[]` | required | The pages, see below. An empty list shows that the file could not be opened. |
| `me` | `string` | required | Your name. |
| `other` | `{ name, signed?, refused? }` | required | Who signs with you, and what they have done so far. |
| `value` | `Answer` | none | What you have done with the file, when you hold it yourself. |
| `defaultValue` | `Answer` | `{}` | The same at the start, when the part holds it. |
| `onChange` | `(value, what) => void` | none | Gets the whole answer after every step, and what the step was: `'signed'`, `'back'`, `'sent'` or `'refused'`. |
| `page` | `number` | none | The page you see, counted from 1, when you hold it yourself. |
| `defaultPage` | `number` | where your first name is missing | The page at the start, when the part holds it. |
| `onPageChange` | `(page: number) => void` | none | Gets the new page. |
| `open` | `boolean` | none | Open or shut, when you hold it yourself. Shut, only the head and a small picture of the file are left. |
| `defaultOpen` | `boolean` | `true` | The same at the start, when the part holds it. |
| `onOpenChange` | `(open: boolean) => void` | none | Gets the new state. |
| `marks` | `{ initials?: Mark, name?: Mark }` | none | Your handwriting from the last time. The seven drawn designs offer it, the three everyday ones do not. |
| `error` | `string` | none | Why the file could not be opened. |
| `onRemind` | `() => void` | none | Shows "Send a reminder" while the other one has not signed. Not in the everyday designs. |
| `onReply` | `(text: string) => void` | none | Shows "Write an answer" when the other one did not sign. Not in the everyday designs. |
| `onAskNew` | `() => void` | none | Shows "Ask for a new file" when the file could not be opened. Not in the everyday designs. |
| `onRetry` | `() => void` | none | Shows "Try again" when the file could not be opened. |
| `locale` | `string` | `"en-US"` | How dates, times and money are written. |
| `currency` | `string` | `"USD"` | The currency of the numbers in a list. |
| `timeZone` | `string` | `"UTC"` | The time zone of all times. |
| `labels` | `Partial<Labels>` | English | The words that the part writes itself, see below. |

A `ViewerPage`:

| Field | Type | What it is |
| --- | --- | --- |
| `title` | `string` | The heading of the page. |
| `blocks` | `Block[]` | What stands on it: `{ label, text }` is a small heading with text, `{ items: [{ label, value }] }` is a list. A number in a list is money. |
| `picture` | `ReactNode` | Instead of `blocks` a page of your own, 600 by 776. It is drawn more than once, small ones too, so it must not hold an `id`. |
| `text` | `string` | The words on your `picture`, for the search. |
| `place` | `'initials' \| 'name'` | Both of you sign on this page. |

An `Answer` is plain data, so you can store it as it is and give it back as `value` or `defaultValue`:

```ts
{ signed: { 2: { mark: { text: 'MO' }, time: '2026-12-19T14:02:00Z' } }, sent: '2026-12-19T14:06:00Z' }
```

- `signed`: your names by the number of their page. `other.signed` is the same for the other one.
- `sent`: when you sent the file.
- `refused`: `{ why, page, time }`, when you did not sign. `other.refused` is the same for the other one.
- A `Mark` is a name: `{ text }` when it was typed, `{ path, width, height }` when it was drawn. `path` is one SVG line in a box of that size.

## Keys

| Key | What it does |
| --- | --- |
| Page Down, Page Up | The next page, the page before |
| `n` | The next place that needs your name |
| `+`, `-`, `0` | Nearer, further, the whole page |
| Enter in the search | The next hit, with Shift the one before. Escape clears the search |
| Enter in the field you type in | Puts the name on the page |
| Backspace in the field you draw in | Takes the last stroke back |

In the drawn designs the first three work wherever the focus is in the card, but not while you type. In the everyday designs they work while the focus is on the pages. There the arrow keys, Home and End go through the small pages and through your places. The second press of a double click does not count, and neither does a key that is held down. In the drawn designs Ctrl and the wheel bring the page nearer too.

## Words

`labels` replaces any word that the part writes. All of them stand in `LABELS` in `shared.tsx`. Some are functions, because the words depend on a number or a name:

```tsx
labels={{ sign: 'Unterschreiben', with: (name) => `Mit ${name}`, left: (count) => (count === 1 ? 'Unterschrift fehlt' : 'Unterschriften fehlen') }}
```

## Good to know

- The card takes the width of its place, from 720 px on.
- Times are 24-hour times. The part sets them from the clock of the computer when somebody signs, sends or refuses.
- The name that you type or draw stays for the next place of the same kind.
- The search looks through all pages, without a difference between large and small letters or accents. It is there only when the pages have words.
- When you hold `value` yourself and do not take over a step, the part does not show it. So your server can have the last word.
- When the other one did not sign, nobody can sign any more. The buttons for that are gone.
- Words that lie over your own picture get a piece of paper under them, so they can be read. Leave the lower part of such a page free when it has a `place`.
- Before the browser has measured the card, and on the server, it is drawn for 1,100 px.
- Every design is a client component and is drawn on the server too.

Many pages and many places:

- Soft, Sheet and Two-tone: the list of your places scrolls from five on.
- Shelf, Ring: pages that are far away share one piece, such as "7 to 39". At 720 px Ring is 1,142 px high.

## What it cannot do

- It does not read PDF files. Give it the words of each page, or a picture of it.
- It says nothing about whether a signature counts before the law. It gives you the name, the page and the time. Who the person is and that nobody changes the file later is up to your server.
- One place on a page, for both of you, always at the same spot: at the bottom for initials, in the lower half for a name.
- Two people. A third one has no place.
- Text on a page does not flow on to the next one. What does not fit on 600 by 776 is cut, so give a long text more pages.
- Nothing narrower than 720 px. On a phone use a page of its own.
- It needs a browser with `light-dark()`, relative colours and container queries: Chrome 125, Safari 17.5, Firefox 128 or newer.
