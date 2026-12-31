# Filter bar

In this project: Soft, Sheet, Two-tone and Nest. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/filter-bar

Four designs for the question over a list: Fulfilment is Unfulfilled, Total is over $50. All take the same props, so you change the design by changing one import.

- `FilterBarNest`: boxes in boxes. A row that does not fit stays one box further out.
- `FilterBarSoft`: soft tiles, one for each filter.
- `FilterBarSheet`: the filters are cells of one sheet.
- `FilterBarTwoTone`: two joined blocks: what it is about, and what was chosen.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { FilterBarNest } from './filter-bar/nest';
import { filterRows } from './filter-bar/shared';
import type { Filter } from './filter-bar/shared';

const [filters, setFilters] = useState<Filter[]>([{ key: 'status', value: 'Packed' }]);

<FilterBarNest
  title="Orders"
  rows={orders}
  rowKey="no"
  item={(order) => ({ id: order.no, name: order.customer, amount: order.total })}
  fields={[{ key: 'status', title: 'Status' }, { key: 'total', title: 'Total', type: 'money' }]}
  value={filters}
  onChange={setFilters}
/>;

const shown = filterRows(orders, filters); // for your own list or table
```

Without `value` the bar keeps the filters by itself. It counts the rows, shows the first ones that are left, and says which filter is in the way when nothing is.

Your own colour: set `--ui-brand` on `<html>`, or on any element that also carries `data-theme`. Dark: `data-theme="dark"`.

What each design needs beside `theme.css`:

| Design | Files |
| --- | --- |
| Nest | its own `.tsx` and `.css`, and the shared files |
| Soft | `soft.tsx`, `soft.css`, `everyday.tsx`, `everyday.css`, `shared.tsx` |
| Sheet | `sheet.tsx`, `sheet.css`, `everyday.tsx`, `everyday.css`, `shared.tsx` |
| Two-tone | `two-tone.tsx`, `two-tone.css`, `everyday.tsx`, `everyday.css`, `shared.tsx` |

The shared files of the first seven are `drawn.tsx`, `drawn.css`, `panel.tsx`, `room.ts`, `shapes.tsx`, `words.tsx` and `shared.tsx`. The files that begin with `demo` or `check` are not needed in your project.

## Props

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `title` | `string` | required | The heading, such as "Orders". |
| `rows` | `Row[]` | required | Every row that can be found. The bar counts them by itself. |
| `rowKey` | column | required | The column that tells rows apart. |
| `item` | `(row) => Item` | required | How a row looks: `name`, and if you like `id`, `detail`, `note`, `amount` (money, added up), `status` and `icon`. |
| `fields` | `Field[]` | required | What people can filter on, see below. |
| `value` | `Filter[]` | none | The filters, when your page keeps them. |
| `defaultValue` | `Filter[]` | those of the chosen set | The filters at the start, when the bar keeps them by itself. |
| `onChange` | `(filters) => void` | none | Runs at every change. |
| `sets` | `FilterSet[]` | none | Questions under a name: `{ name, filters }`. |
| `defaultSets` | `FilterSet[]` | none | The sets at the start. Without `sets` and `defaultSets` nothing can be kept. |
| `onSetsChange` | `(sets) => void` | none | Runs when people keep a question. |
| `selected` | `string \| null` | none | The name of the chosen set, when your page keeps it. |
| `defaultSelected` | `string \| null` | none | The chosen set at the start. |
| `onSelect` | `(name) => void` | none | Runs when people press a set or keep one. |
| `open` | `boolean` | none | Large, or one line when `false`. Not in Soft, Sheet and Two-tone. |
| `defaultOpen` | `boolean` | `true` | The same at the start. |
| `onOpenChange` | `(open) => void` | none | Runs when the bar becomes one line, or large again. |
| `defaultActive` | `string` | none | The key of the filter that looks as if it is being changed at the start. Shelf shows it open. Not in Soft, Sheet and Two-tone. |
| `label` | `string` | the title | The name of the bar for a screen reader. |
| `locale` | `string` | `en-US` | The language and habits for numbers. |
| `currency` | `string` | `USD` | For `amount` and for fields of the type `money`. |
| `labels` | `Partial<Labels>` | English | Every word that the bar adds to yours. |

A `Field` has `key` (a column of your rows), `title`, and if you like:

- `type`: `choice` (default), `number` or `money`.
- `options`: `{ value, label, icon }[]` for a choice. Without them they are the values in your rows.
- `start`: where a new filter on a number begins. Default: the middle of your numbers.
- `is`, `over`, `upTo`: the words between title and answer, when those in `labels` do not fit. "Items over 1" is `over: 'over'`.
- `icon`: shown by Soft, Sheet and Two-tone.

A `Filter` is `{ key, value }`. For a number it means over `value`, and with `upTo: true` up to and with it. With `off: true` it is switched off, but not lost.

## Words

`labels` takes `count(total, printed)`, `rows`, `all`, `none`, `zero`, `found(count, total)`, `of(total)`, `more(count)`, `showMore(count)`, `showLess`, `is`, `over`, `upTo`, `anything`, `filters`, `otherFilters(count)`, `add`, `off`, `switchOn`, `switchOff`, `takeOut`, `takeAllOut`, `inTheWay(filter, count)`, `blocks`, `clash`, `leftWithEach`, `left(count)`, `stops(count, names)`, `sets`, `changed`, `keep`, `back`, `name`, `newName`, `small` and `open`. The English ones are in `shared.tsx`. "12 orders" is `count: (n, printed) => (n === 1 ? '1 order' : `${printed} orders`)`.

## Many rows, many filters

- Up to 24 rows the drawings show each one by name. More rows become numbers and lanes.
- Dial, Views, Shelf, Soft, Sheet and Two-tone show every filter. Overlap, Stream, Fuse, Nest and the one line put those without room together as "4 more filters". A press on that opens the list.

## Keyboard

Tab goes through the bar, Enter opens a filter, the arrow keys go through its answers, Escape closes. Delete on a filter takes it out. The number has a real slider beside the field. In Dial and Views the rings and pictures are answers too: the arrow keys turn them.

## What fits

- Soft, Sheet and Two-tone: 340 px and more.
- The seven drawn designs: 720 px and more. Under 800 px they leave out the place of a row. On a phone take one of the first three.

## What it can not do

- It does not load or search. It needs all rows in the browser, and it was tested with 480.
- One answer for each field: not "Packed or Shipped", and no two filters on one field.
- A number is over or up to one amount, not between two. People can not type a number under zero. No dates.
- The list under the bar shows the first rows. It does not replace your own list.
- A kept set can be replaced, but not renamed or deleted.
- The filters are not written into the address or into a form.
- No layout for languages that run from right to left.
- It needs a browser from the second half of 2024 or later, because of `light-dark()` and relative colours.
- Tested on Linux in Chrome, in Firefox and in WebKit, the engine of Safari. Not tested in Safari itself. React 18 was not tested.
