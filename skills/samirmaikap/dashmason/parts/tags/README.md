# Tags

In this project: Soft, Sheet, Two-tone and Nest. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/tags

Four designs for a field with tags: what is on, what can be added, and a place to type. All take the same props, so you change the design by changing one import.

- `TagsSoft`: the round sign says it, a tick is on and a plus can be added.
- `TagsSheet`: field and suggestions are one sheet.
- `TagsTwoTone`: the block in front counts the tags. Every tag is joined to its cross.
- `TagsNest`: a box in a box in a box.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { TagsSoft } from './tags/soft';

<TagsSoft
  title="Tags"
  note="Order #4827"
  items={[{ label: 'Gift' }, { label: 'WINTER10' }, { label: 'Wholesale' }, { label: 'Fragile' }]}
  defaultValue={['Gift', 'WINTER10']}
  onChange={(tags) => save(tags)}
/>;
```

Your own colour: set `--ui-brand` on `<html>`, or on any element that also has `data-theme`. Dark: `data-theme="dark"`.

What each design needs beside `theme.css`:

| Design | Files |
| --- | --- |
| Soft | `soft.tsx`, `soft.css`, `everyday.tsx`, `everyday.css`, `shared.tsx`, `shared.css` |
| Sheet | `sheet.tsx`, `sheet.css`, `everyday.tsx`, `everyday.css`, `shared.tsx`, `shared.css` |
| Two-tone | `two-tone.tsx`, `two-tone.css`, `everyday.tsx`, `everyday.css`, `shared.tsx`, `shared.css` |

## Props

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `title` | `string` | required | The heading of the card. |
| `note` | `string` | none | Words at the top right, such as the order that the tags belong to. |
| `items` | `{ label: string }[]` | required | The tags to choose from, in the order they are shown. The name of a tag is also its value, so every name is there once. |
| `value` | `string[]` | none | The names of the tags that are on, when you hold them yourself. |
| `defaultValue` | `string[]` | `[]` | The names of the tags that are on at the start, when the part holds them. |
| `onChange` | `(value: string[]) => void` | none | Gets all tags that are on after every change, in the order they were added. |
| `name` | `string` | none | Sends the tags with a form under this name, one entry for each tag: `formData.getAll('tags')`. |
| `required` | `boolean` | `false` | A form is not sent before one tag is on. |
| `disabled` | `boolean` | `false` | Shows only the tags that are on. Nothing can be changed. |
| `hint` | `string` | the number of tags | The line under the tags while there is nothing else to say. |
| `failed` | `string[]` | none | Tags that are on but could not be saved. They get their own look, and the line names them. |
| `onRetry` | `(tags: string[]) => void` | none | Adds the button "Try again". It gets the tags of `failed`. |
| `labels` | `Partial<Labels>` | English | The words that the part writes itself, see below. |

A tag in `value` that is not in `items` is shown too, before the others. So a tag that somebody typed last week does not get lost.

## Keys

Type to find a tag. Enter adds the marked one, or creates a new one when no tag has that name. The arrow keys walk through the suggestions, before you type too. Escape clears the field. Backspace in the empty field takes off the last tag you added. Tab goes to every cross and every suggestion.

## Words

`labels` replaces any of these.

```ts
{ field: 'Add a tag', locked: 'Tags are locked', on: 'Tags that are on', off: 'Suggestions', empty: 'No tags yet',
  add: (tag) => `Add ${tag}`, remove: (tag) => `Take off ${tag}`, create: (tag) => `Create “${tag}”`,
  count: (tags) => `${tags} tags on`, added: (tag, tags) => `${tag} added, ${tags} on`,
  removed: (tag, tags) => `${tag} taken off, ${tags} on`, already: (tag) => `${tag} is already on`,
  enterAdds: (tag) => `Enter adds ${tag}`, enterCreates: 'No tag has this name yet. Enter creates it',
  required: 'Add at least one tag', failed: (tags) => `${tags[0]} was not saved.`,
  retry: 'Try again', saved: (tags, count) => `${tags.join(', ')} saved, ${count} on` }
```

The built-in functions also know "1 tag on" and "none on". Give them all for another language.

## Good to know

- The card takes the width of its place. It is drawn for 340 px and wider.
- In the ten drawn designs a name that is too long ends in dots. The whole name unfolds under the mouse and for the keyboard, and Escape folds it again. In Soft, Sheet and Two-tone a long name goes on to a second line.
- Upper and lower case count as the same while you type, so "gift" finds "Gift" and is not added a second time.
- Folders and Bend draw a shape behind the tags, and Shelf, Quilt, Pocket and Sides place the tags by the width of the card. Shelf and Pocket also measure the names. The server draws them for a card of 480 px, and the browser corrects that as soon as the script runs.
- In Shelf, Quilt and Pocket what is on is one shape. It grows in 0.3 seconds when a tag is added, and is there at once when the system asks for less movement. A tag that was not saved is orange and stands apart from the shape until it is saved.
- Every design is a client component and is drawn on the server too.

## What it cannot do

- It saves nothing. `onChange` gives you the tags; say with `failed` which ones did not arrive.
- No loading state. Show your own placeholder until the tags are there.
- Resetting a form does not bring back the first tags.
- A tag cannot be renamed, moved or deleted from `items` in the field.
- With hundreds of `items` every suggestion is drawn. Give it the ones that matter, and add the others by typing.
- It needs a browser with `light-dark()`, relative colours and container queries: Chrome 123, Safari 17.5, Firefox 128 or newer.
