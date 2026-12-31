# Form fields

In this project: Soft, Sheet, Two-tone and Nest. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/form-fields

Four designs for a short form. All of them take the same props, so you change the design by changing one import.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { FormSoft } from './form-fields/soft';

<FormSoft
  title="Add a product"
  items={[
    { name: 'name', label: 'Product name', required: true },
    { name: 'price', label: 'Price', type: 'money', required: true },
    { name: 'stock', label: 'In stock', type: 'number' },
  ]}
  onSubmit={(event) => save(new FormData(event.currentTarget))}
/>;
```

Your own colour: set `--ui-brand` on `<html>`, or on any element that also has `data-theme`. Dark: `data-theme="dark"`.

## The designs

Every design needs its own `.tsx` and `.css`, and these four: `shared.tsx`, `shared.css`, `data.ts`, `letters.ts`. Some need two or three more.

| Design | What it is | Files | Needs too | Narrowest card |
| --- | --- | --- | --- | --- |
| `FormNest` | Each question sits inside the one before it. | `nest` | | 400 px |
| `FormSoft` | Soft blocks. An answered one turns deep blue and joins the ones beside it. | `soft` | `everyday.tsx`, `everyday.css` | 340 px |
| `FormSheet` | One clean sheet. The line you are in comes forward. | `sheet` | `everyday.tsx`, `everyday.css` | 340 px |
| `FormTwoTone` | The name in a block of colour, joined to the answer. | `two-tone` | `everyday.tsx`, `everyday.css` | 340 px |

## Props of the form

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `title` | `string` | required | What the form is for. It is also its name for a screen reader. |
| `items` | `FormItem[]` | required | The questions, in order. |
| `onSubmit` | `(event) => void \| Promise<void>` | none | Called when every answer is right. The form stays on the page and says "Saved", after your promise if you return one. |
| `action` | `string` | none | Where the browser posts the answers when there is no `onSubmit`. |
| `value`, `defaultValue` | `Record<string, string>` | empty | The answers, by the name of their item. `defaultValue` only fills the form at the start. |
| `onChange` | `(value) => void` | none | Hears all answers after every change. |
| `open`, `defaultOpen` | `string \| null` | first empty question | The name of the open question, `null` for none. Knob, Stretch, Swell, Soft, Sheet and Two-tone begin with none. |
| `onOpenChange` | `(name) => void` | none | Hears which question is open. |
| `disabled` | `boolean` | `false` | Switches the whole form off. |
| `locale` | `string` | `en-US` | Where the sign of the currency stands, and how the examples in a mistake are written. |
| `currency` | `string` | `USD` | The currency of every `money` question. |
| `labels` | `Partial<FormLabels>` | English | The words that the form writes itself, see below. |

## Props of one question

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `name` | `string` | required | The name of the answer in the form data. Every question needs its own. |
| `label` | `string` | required | What is asked. |
| `type` | `'text' \| 'email' \| 'tel' \| 'url' \| 'money' \| 'number' \| 'code' \| 'long'` | `text` | What may be typed. `money` takes 24.00, `number` whole numbers, `code` letters, numbers and dashes. `long` is a text of several lines in Soft, Sheet and Two-tone. |
| `options` | `string[]` | none | Makes the question a list to choose from. |
| `required` | `boolean` | `false` | The form is not sent while this answer is empty. |
| `disabled` | `boolean` | `false` | Switches this question off. Like any switched-off field, it is not in the form data. |
| `placeholder` | `string` | `Type here`, `Choose one` | The words in an empty field. |
| `scaleTo` | `number` | fits the answer | Where the scale of a number ends in Knob and Stretch, such as `50`. More can still be typed, and then the scale grows. |
| `maxLength` | `number` | none | The most letters the field takes. |
| `pattern` | `string` | by type | A rule of your own, written as for the `pattern` of an `<input>`. |
| `wrongText` | `string` | by type | Your words when the answer breaks the rule. |
| `error` | `string` | none | A mistake that you found, such as a name that is taken. It goes when the answer changes. |

## Words

`labels` replaces any of these. `{count}`, `{total}`, `{label}` and `{example}` are filled in for you.

```ts
{ submit: 'Save', saved: 'Saved', count: '{count} of {total} filled in', of: 'of {total}',
  placeholder: 'Type here', short: 'Type', choose: 'Choose one', worth: 'Worth', missing: '{label} is still empty.',
  money: '{label} must be a number, like {example}.', number: '{label} must be a whole number, like {example}.',
  code: '{label} can hold letters, numbers and dashes.', less: 'One less', more: 'One more' }
```

`of` stands in the middle of Clover, under the number of answers. There is room for about six letters. `short` takes the place of `placeholder` where a number in Knob has too little room for it. `worth` stands in Stretch, over what the two numbers come to.

For your own patterns, and for `email` and `url`, the browser has its own words in the language of the reader. `wrongText` replaces them.

## Good to know

- Everything is a real `<form>` with real `<input>`, `<select>` and `<textarea>` elements. Tab, Enter, the keyboard of a phone and `FormData` work without any code of yours.
- An answer is looked at when the reader leaves the question, and all of them when the form is sent. A mistake is named in words, takes the warning colour, and is read out.
- In Knob and Stretch the second and the third question need the type `money` or `number`. The arrow keys count up and down in both, Page Up and Page Down by ten, so nobody has to pull. The knob, the tank and the corner of the sheet are no stops of the Tab key. In Swell a number has two buttons, one less and one more, while its question is open.
- Answers reach you as typed: `24.00`, or `24,00` from a reader who writes it so. Nothing is rounded.
- With a server function: `onSubmit={async (event) => { await save(new FormData(event.currentTarget)); }}`.
- Long answers get smaller letters, down to 15 px, and then end in dots. Open the question to read all of it. A long name ends in dots too, with the whole name when the mouse rests on it. In Sheet and Two-tone it goes on to a second line.
- The eight designs made for exactly 4 questions show the first four, and write a warning in the console while you develop if they get another number. The others look best with three to five questions. Soft, Sheet and Two-tone take any number.
- In Window, Corner, Clover, Drum and Soft an answered question is one shape with the others. An empty one stays apart, and so does one with a mistake. No question moves while somebody types.
- The server draws the form at a width of 480 px. In a card of another width it settles as soon as the page is alive.

## What it cannot do

- No file, date, check box or radio questions, and no search in a list.
- One question per line of thought: no groups, no steps, no "add another".
- In Ring, Hand and Shelf there is little room: keep closed answers under about 18 letters.
- In Swell a cell grows when its question opens, so the others get smaller and their words move a little.
- In Window the second answer stands in a round. It has room for about nine signs, such as `$1,249.00`.
- A list opens in the look of the design in Chrome and Edge 135 or newer. Other browsers open their own list.
- It needs a browser with `light-dark()`, relative colours and container queries: Chrome 123, Safari 17.5, Firefox 128 or newer.
