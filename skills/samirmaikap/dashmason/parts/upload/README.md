# File upload

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/upload

Three designs to collect photos or other files, up to six. All of them take the same props, so you change the design by changing one import.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { UploadSoft } from './upload/soft';

<form action="/products" method="post" encType="multipart/form-data">
  <UploadSoft title="Photos" note="Stoneware mug, oat" name="photos" required />
  <button>Save product</button>
</form>;
```

The files go with the form, as from any file field. To send each one at once, give `send`. The form then sends the answers of your server:

```tsx
<UploadSoft
  title="Photos"
  name="photos"
  defaultValue={[{ id: '71', name: 'front.jpg', size: 2_400_000, src: '/photos/71.jpg' }]}
  send={async (file, { signal }) => (await fetch('/photos', { method: 'POST', body: file, signal })).text()}
/>;
```

Your own colour: set `--ui-brand` on `<html>`, or on any element that also has `data-theme`. Dark: `data-theme="dark"`.

## The designs

Every design needs its own `.tsx` and `.css`, and these five: `shared.tsx`, `shared.css`, `data.ts`, `shapes.ts`, `width.ts`. The last column says what else. A name without an ending means both files, the `.tsx` and the `.css`.

| Design | What it is | Files | Also needs |
| --- | --- | --- | --- |
| `UploadSoft` | Every photo is a soft tile. The round sign says: in, on its way, or too big. | `soft` | `everyday` |
| `UploadSheet` | Everything on one sheet. The photo on its way comes forward. | `sheet` | `everyday` |
| `UploadTwoTone` | The name in a block of colour, joined to its size in one line. | `two-tone` | `everyday` |

The first nine always have six places and never change their height. They fit into 300 px. The last three grow with their photos, take as many as you say, and need 340 px. The files that begin with `demo` or `check` are not needed in your project.

## Props

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `title` | `string` | required | What is collected. |
| `note` | `string` | none | Words at the top right. |
| `value`, `defaultValue` | `Photo[]` | empty | The photos. `defaultValue` only fills the card at the start. |
| `onChange` | `(value: Photo[]) => void` | none | Hears all photos after every change, also while one is on its way. |
| `send` | `(file, { onProgress, signal }) => Promise<string>` | none | Sends one file at once and answers with what the form sends for it, such as its address. Call `onProgress` with the bytes that have arrived. `signal` stops when somebody removes the photo. |
| `name` | `string` | none | The name in the form data. |
| `required` | `boolean` | `false` | The form is not sent without a photo. |
| `disabled` | `boolean` | `false` | Nothing can be added or removed, and the form sends nothing. |
| `hint` | `string` | none | What has to happen first, such as "Save the product first". Shown while `disabled`. |
| `error` | `string` | none | A mistake that you found. It goes when somebody changes the photos. |
| `accept` | `string[]` | `['JPG', 'PNG', 'WebP', 'TIF']` | The kinds of files, as people write them. |
| `maxSize` | `number` | `10_000_000` | The largest file, in bytes. |
| `max` | `number` | `6` | Only for Soft, Sheet and Two-tone: how many fit. |
| `selected`, `defaultSelected` | `string \| null` | `null` | Only for Stage and Shelf: the `id` of the photo that stands large. `null` lets the design choose: what needs you, or is on its way. |
| `onSelect` | `(id: string \| null) => void` | none | Hears which photo was pressed. |
| `locale` | `string` | `en-US` | How sizes and numbers are written. |
| `labels` | `Partial<UploadLabels>` | English | The words that the card writes itself. |

A photo:

| Field | Type | What it is |
| --- | --- | --- |
| `id`, `name` | `string` | Required. The name is the name of the file. |
| `size` | `number` | In bytes. |
| `src` | `string` | The address of the photo itself. Only Waves, Soft, Sheet and Two-tone show it. |
| `state` | `'in' \| 'sending' \| 'failed'` | Default: `in`. |
| `sent` | `number` | While it is sent: how many bytes have arrived. |
| `value` | `string` | What the form sends for it. Default: its `id`. |
| `file` | `File` | The file, if it was chosen here. |

## Words

`labels` replaces any of these. Words in curly brackets are filled in for you. A text with a `{count}` can have one form for each plural of your language, such as `{ one: '…', few: '…', other: '…' }`.

```ts
{ choose: 'Choose files', replace: 'Replace', retry: 'Retry',
  drop: 'Drop photos here', dropMore: 'Drop here', upTo: 'Up to {max}, {size} each',
  more: { one: '{count} more, {size} at most', other: '{count} more, {size} each' }, moreShort: '{count} more',
  letGo: { one: 'Let go to add {count} photo', other: 'Let go to add {count} photos' }, letGoShort: 'Let go to add', room: 'Room for {count}',
  off: 'No photos can be added now', then: 'Then you can add photos', taken: 'All {max} places are taken', removeFirst: 'Remove one first',
  none: 'No photos yet', in: '{count} of {max} in', sending: { one: '{count} on its way', other: '{count} on their way' },
  tooBig: '{count} too big', notSent: '{count} not sent', allIn: 'All {max} in. Remove one to add another',
  partOf: '{part} of {size}', soFar: '{size} so far', waiting: 'On its way', isTooBig: '{size}, too big',
  isOver: '{size}, limit is {max}', isAbove: 'Over {max}', isNotSent: 'Not sent' }
```

The sentences about what just happened, and the words that only a screen reader hears, stand with these in `data.ts`. If you collect something else than photos, replace those with the word "photo" in them.

## Good to know

- The whole card takes a drop, also over its title. A file let go beside the card is not opened by the browser.
- "Choose files" is the browser's own file field. The files that are in lie in it, so `FormData`, `required` and the reset of a form work as always.
- While a photo is on its way, too big or not sent, the browser does not send the form and says why. Replace or Remove clears the way.
- A file that is too big stays in its place until it is replaced, so nobody wonders where it went. A wrong kind of file, or one too many, is named in the line below and not taken.
- A size above the limit is rounded up: 10.01 MB never reads as 10 MB.
- `fetch` cannot tell how much has arrived. Then leave `onProgress` out: the photo says "On its way" and shows no share. `XMLHttpRequest` can tell. For a photo that you steer yourself, `sent` without `size` says "3.1 MB so far".
- Every design is whole without a picture. Waves, Soft, Sheet and Two-tone put the photo itself before its name, as a small square, when it has a `src` or was chosen here. What the browser cannot show, such as a TIF, has only its name.
- The other eight show no pictures. Their shapes say how far a photo is, and a picture would need a second layout.
- After Remove the keys go on with the next photo.
- 1 MB is 1,000,000 bytes.

## What it cannot do

- The check of kinds and sizes is a help for people, not a lock. Check both on your server.
- It does not turn, cut or shrink photos, and does not change their order.
- It does not send a large file in pieces, and does not go on where a line broke off. "Retry" begins again.
- Only files. A picture dragged out of another web page is not taken.
- More than six photos only in Soft, Sheet and Two-tone.
- It needs a browser with `light-dark()`, relative colours and container queries: Chrome 123, Safari 17.5, Firefox 128 or newer.
