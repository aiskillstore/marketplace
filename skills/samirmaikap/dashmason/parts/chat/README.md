# Chat

In this project: Soft, Sheet, Two-tone and Nest. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/chat

Four designs for the talk about an order, a stay or a ticket. The client and the team write in one place, and you always see who can read what you write. All of them take the same props, so you change the design by changing one import.

- `ChatNest`: every answer lies in the message it answers.
- `ChatSoft`: soft bubbles. What stays in the team lies in a soft tray.
- `ChatSheet`: the talk on one sheet, with a line between the messages. What waits for you reaches over its edge.
- `ChatTwoTone`: who can read it stands in a block of colour, joined to the messages.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { ChatSoft } from './chat/soft';

<ChatSoft
  title="Order #4827"
  people={[
    { id: 'mira', name: 'Mira Okafor', picture: <img src="/mira.png" alt="" /> },
    { id: 'dev', name: 'Dev Patel' },
    { id: 'aiko', name: 'Aiko Tanaka' },
  ]}
  me="mira"
  client="aiko"
  defaultValue={[
    { id: '1', by: 'aiko', to: 'client', at: '2026-12-19T13:40', text: 'Could it arrive before the 25th?' },
    { id: '2', by: 'dev', to: 'team', at: '2026-12-19T14:04', text: 'Mira, the shipping label is still open.', asks: 'mira' },
  ]}
  now="2026-12-19T14:06"
  onSend={(message) => sendToServer(message)}
/>;
```

Your own colour: set `--ui-brand` on `<html>`, or on any element that also has `data-theme`. Dark: `data-theme="dark"`.

What each design needs beside `theme.css`:

| Design | Files |
| --- | --- |
| Nest | `<design>.tsx`, `<design>.css`, `card.tsx`, `card.css`, `data.ts`, `hooks.ts`, `use-chat.ts` |
| Soft, Sheet, Two-tone | `<design>.tsx`, `<design>.css`, `everyday.tsx`, `everyday.css`, `everyday-message.tsx`, `everyday-writing.tsx`, `everyday-icon.tsx`, `data.ts`, `hooks.ts`, `use-chat.ts` |

The narrowest card is 720 px for all of them. The files that begin with `demo` or `check` are not needed in your project.

## Props

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `title` | `string` | required | What the talk is about, such as "Order #4827". |
| `people` | `Person[]` | required | Everybody who writes here. |
| `me` | `string` | required | The `id` of the person who sits in front of it. |
| `client` | `string` | required | The `id` of the client. Everybody else belongs to the team. |
| `value` | `Message[]` | none | The messages, the oldest first. With it you steer the chat from outside. |
| `defaultValue` | `Message[]` | no messages | The messages at the beginning. |
| `onChange` | `(value: Message[]) => void` | none | Is told all messages after each change. |
| `onSend` | `(message: Message) => Promise<unknown> \| void` | none | Takes one message to your server. If the promise fails, the message says "Not sent" and can be sent again. |
| `reader` | `'team' \| 'client'` | none | Who will read what is being written. With it you steer that from outside. |
| `defaultReader` | `'team' \| 'client'` | `team`, in Zip `client` | Who it is at the beginning. |
| `onReaderChange` | `(reader) => void` | none | Is told when somebody changes it. |
| `solved` | `{ by, at } \| null` | none | Who solved it and when, `null` while it is open. With it you steer that from outside. |
| `defaultSolved` | `{ by, at } \| null` | `null` | How it begins. |
| `onSolvedChange` | `(solved) => void` | none | Is told when somebody solves it or opens it again. |
| `open` | `boolean` | none | `false` draws the small form. In Soft, Sheet and Two-tone it shows only the message that waits for you. |
| `defaultOpen` | `boolean` | `true` | How it begins. |
| `onOpenChange` | `(open: boolean) => void` | none | Is told when somebody folds Soft, Sheet or Two-tone. The eight drawings have no button for it. |
| `writing` | `{ by, to } \| null` | none | Who is writing at the moment, and to whom. |
| `seen` | `string` | none | When you were last here. Later messages count as new. |
| `now` | `string` | the newest message | For "2 min" and "Yesterday". New messages get this time too, or that of the computer. |
| `topics` | `Topic[]` | none | What messages can be about. Stem and Shelf sort the talk by it. |
| `locale` | `string` | `en-US` | The language and habits for times. |
| `timeZone` | `string` | `UTC` | The zone for times that end in `Z` or an offset. Other times are shown as you write them. |
| `labels` | `Partial<ChatLabels>` | English | Every word the chat adds to yours. `defaultLabels` in `data.ts` lists them all. |

All times are ISO dates with a time, such as `2026-12-19T14:06` or `2026-12-19T13:06:00Z`.

### `Person`

| Field | Type | What it does |
| --- | --- | --- |
| `id` | `string` | Different for everybody. |
| `name` | `string` | The whole name. |
| `short` | `string` | What everybody calls them. Without it the first word of the name. |
| `picture` | `ReactNode` | A square photo or drawing. Without it the first letters of the name stand there. |

### `Message`

| Field | Type | What it does |
| --- | --- | --- |
| `id` | `string` | Different for every message. |
| `by` | `string` | The `id` of the person who wrote it. |
| `to` | `'team' \| 'client'` | Who can read it: only the team, or the client as well. |
| `at` | `string` | When it was written. |
| `text` | `string` | The words. |
| `answers` | `string` | The `id` of the message it answers. |
| `asks` | `string` | The `id` of the person who has to answer. The newest one on each side "waits for you" until an answer is there. |
| `topic` | `string` | The `id` of a topic. |
| `photo` | `{ label, name, image }` | A photo that was sent, and what it shows in words. With `image`, such as an `<img>`, the photo itself is shown. Without it the `name` of the file stands on a small piece. |
| `state` | `'sending' \| 'failed'` | On its way, or it did not arrive. |
| `isGone` | `boolean` | Taken back. The words are not drawn any more. |

### `Topic`

`id` and `label`. In Stem a thing that nobody has talked about yet stands there too, in the pale colour.

## Good to know

- Words begun for the team ask once before they go to the client: "Written for the team. Send it to Aiko?" Only a press on the button answers that. Enter does not, and a double press does not either.
- Changing who reads it never empties the field and never sends anything.
- Enter sends, Shift and Enter makes a new line, Escape lets go of the question or of the message you answer.
- What you send answers the message that waits for you, unless you choose another one.
- In the eight drawings you press a message to read all of it, to answer it or to take it back. The arrows go from one to the next. Ctrl or Cmd and Z goes one step back.
- In Shelf a press on a closed book opens it. What you send then belongs to its topic.
- What has no room on a drawing is counted in the head, "192 earlier". Press it to read them all.
- In Soft, Sheet and Two-tone the talk scrolls. Up and down go from message to message, Enter answers, Delete takes your own message back.
- A message from somebody else is read out by a screen reader. While you read further up, new ones are only counted.
- The chat is a client component and is drawn on the server too, at the size of a card of 1100 px.

## What it cannot do

- It keeps no secrets. What you hand in is on the page, so never send messages with `to: 'team'` to the client's own browser. It is made for the team's side.
- A message that was taken back keeps its words in `value`, so that Undo can bring them back. Delete them on your server.
- It opens no connection. Put new messages into `value` as they come in.
- One client, and one person who has to answer a message.
- Plain words and one photo for each message. No files to send, no links to press, no smileys to pick.
- Nobody can change a message after it was sent, only take it back.
- Not for a phone. Below 720 px it has no room for its words.
- No loading state. Show your own placeholder until the messages are there.
- It needs a browser with `light-dark()`, relative colours and container queries: Chrome 123, Safari 17.5, Firefox 128 or newer.
