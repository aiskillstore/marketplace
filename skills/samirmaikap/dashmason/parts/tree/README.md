# Tree

In this project: Soft, Sheet, Two-tone and Nest. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/tree

Four designs for groups in groups: products, folders, rooms, pages. All take the same props, so you change the design by changing one import.

- `TreeSoft`: every group is one soft block with its entries inside.
- `TreeSheet`: everything on one sheet. The entry you are on comes forward.
- `TreeTwoTone`: the name in a block of colour, joined to how many are inside.
- `TreeNest`: a box in a box.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { TreeSoft } from './tree/soft';

<TreeSoft
  title="Products"
  items={[
    { label: 'Kitchen', items: [{ label: 'Stoneware mug, oat' }, { label: 'Walnut serving board' }] },
    { label: 'Garden', items: [] },
  ]}
  defaultOpen={['Kitchen']}
  defaultSelected="Stoneware mug, oat"
  onSelect={(id) => show(id)}
/>;
```

Your own colour: set `--ui-brand` on `<html>`, or on any element that also has `data-theme`. Dark: `data-theme="dark"`.

What each design needs beside `theme.css`:

| Design | Files |
| --- | --- |
| Soft | `soft.tsx`, `soft.css`, `everyday.tsx`, `everyday.css`, `shared.tsx`, `shared.css` |
| Sheet | `sheet.tsx`, `sheet.css`, `everyday.tsx`, `everyday.css`, `shared.tsx`, `shared.css` |
| Two-tone | `two-tone.tsx`, `two-tone.css`, `everyday.tsx`, `everyday.css`, `shared.tsx`, `shared.css` |
| Nest | the two files with the name of the design, such as `waves.tsx` and `waves.css`, and `shared.tsx`, `shared.css` |

## Props

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `title` | `string` | required | The heading of the card, and the name of the tree for a screen reader. |
| `items` | `TreeItem[]` | required | What is in the tree, see below. |
| `open` | `string[]` | none | The ids of the groups that are open, when you hold them yourself. |
| `defaultOpen` | `string[]` | `[]` | The ids of the groups that are open at the start, when the part holds them. |
| `onOpenChange` | `(open: string[]) => void` | none | Gets the ids of all open groups after every change. |
| `selected` | `string` | none | The id of the entry you are on, when you hold it yourself. |
| `defaultSelected` | `string` | none | The id of the entry you are on at the start, when the part holds it. |
| `onSelect` | `(id: string) => void` | none | Gets the id of the entry that was pressed. |
| `onAdd` | `(group: string) => string \| void` | none | Somebody wants to add something to an empty group. Add it to `items` and return its id, and the tree goes to it. Without `onAdd` an empty group only says that it is empty. |
| `locale` | `string` | `"en-US"` | How the numbers are written. |
| `labels` | `Partial<Labels>` | English | The words that the part writes itself, see below. |

A `TreeItem`:

| Field | Type | What it is |
| --- | --- | --- |
| `label` | `string` | Its name. |
| `id` | `string` | Needed when a name is there twice. Without it the name is the id. |
| `items` | `TreeItem[]` | Makes it a group. An empty list is an empty group. |
| `href` | `string` | Makes an entry a link. |

## Keys

Tab goes to the entry you are on, and once more leaves the tree. Up and down go from row to row, Home and End to the first and the last. Right opens a group or goes into it, left shuts it or goes to the group around it. A letter goes to the next name that begins with it. Enter and the space bar press a row.

An empty group asks first: one press says what to do, the second one adds. A double press counts once, so nothing is added by accident.

## Words

`labels` replaces any of these.

```ts
{ count: (items, written) => `${written} items`, empty: 'Empty', none: 'Nothing here yet', add: 'Add an item', addShort: 'Add',
  ask: (group) => `${group} is empty. Press again to add an item.`, nothing: (group) => `${group} is empty.`,
  added: (item, group) => `${item} is in ${group}.`, here: 'you are in here' }
```

`written` is the number in the way of the `locale`. The built-in `count` also knows "1 item". `addShort` stands where there is no room for `add`.

## Good to know

- The card takes the width of its place. Soft, Sheet and Two-tone are drawn for 340 px and wider, the eight others for 280 px and wider.
- The number beside a group is how many entries lie in it, however deep.
- A shut group that you are in is marked as the place where you are.
- Shelf and Column have room for one open main group. When more are in `open` they show the one you pressed last, and `onOpenChange` gets only that one after the next press. Groups inside it stay open beside each other.
- In Shelf, Column and House the number beside a group is large, and the entry you are on is one shape with its group. No design shows icons or pictures.
- Fuse, Shelf, Column and House measure in the browser. Before that, on the server, every row has a plain ground of its own.
- A long name goes on to the next line. No name is cut.
- An entry may stand beside the main groups. It then looks like a group of its own.
- Every design is a client component and is drawn on the server too.

## What it cannot do

- It is drawn for five levels. Deeper ones work, but there is little room left for their names.
- Nothing can be dragged, renamed, deleted or marked with a tick, and only one entry is selected at a time.
- Something new can be added from an empty group only. For the others put your own button beside the tree.
- No loading state for a group. Put its entries into `items` when they are there.
- Every row of an open group is drawn. With thousands of entries in one open group give it fewer.
- It needs a browser with `light-dark()`, relative colours and container queries: Chrome 125, Safari 17.5, Firefox 128 or newer.
