# Checkbox and radio

In this project: Soft, Sheet, Two-tone and Nest. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/choice

Four designs of the same thing: a list to pick from. Several can be picked (boxes, "Select all" and a total), or only one (radios). All take the same props, so you swap the design by changing one import. React 18 or 19, nothing else.

## Use it

1. Copy the files of one design from the table below, and `theme.css`, into your project.
2. Load `theme.css` once, set your colour and font there.
3. Write:

```tsx
import { ChoiceSoft } from './choice/soft';

<form action={refund}>
  <ChoiceSoft
    title="Refund #4827"
    name="refund"
    multiple
    required
    action="Refund"
    labels={{ total: 'To refund' }}
    defaultValue={['mug']}
    items={[
      { value: 'mug', label: 'Stoneware mug, oat', hint: 'qty 2', price: 48 },
      { value: 'board', label: 'Walnut serving board', price: 159 },
    ]}
  />
</form>
```

These are the browser's own boxes and radios. The form gets one entry for each item that is picked: `new FormData(form).getAll('refund')`.

## Props

| Prop | What it is |
|---|---|
| `title` | The heading. It also names the group for a screen reader. |
| `items` | The list. See below. |
| `multiple` | Several can be picked. Without it only one can. |
| `name` | The name in the form. |
| `value`, `defaultValue` | A list of the values that are picked, with radios too. `value` steers from outside, `defaultValue` is only the start. |
| `onChange` | Gets the new list, in the order of `items`. |
| `required` | Something has to be picked. Without a pick the form is not sent: the list designs and the everyday ones say so, Corner, Niche and Rise switch the button off. |
| `disabled` | Switches off everything. |
| `error` | What is wrong, in your words. Corner, Niche and Rise have no place for it, there only a screen reader hears it. |
| `action` | The words of the button, only with `multiple`. It sends the form. Without it there is no button. |
| `actionIcon` | The icon of that button. Shown by Soft, Sheet and Two-tone. |
| `labels` | Your words for `all`, `total`, `count` and `none`. |
| `locale`, `currency` | For the prices. `en-US` and `USD` if you say nothing. |

An item has a `value` and a `label`, and may have a `hint` ("qty 2"), a `price` and `disabled`. On an item that is switched off the `hint` says why. Without any price the total counts: "4 of 7".

In Corner, Niche and Rise what is picked grows together with the money: the picked items and the total are one shape, and what is left out stays apart.

## Files

| Design | Files |
|---|---|
| Soft | `soft.tsx` `soft.css` `everyday.tsx` `everyday.css` `shared.ts` |
| Sheet | `sheet.tsx` `sheet.css` `everyday.tsx` `everyday.css` `shared.ts` |
| Two-tone | `two-tone.tsx` `two-tone.css` `everyday.tsx` `everyday.css` `shared.ts` |
| Nest | `nest.tsx` `nest.css` `rows.tsx` `rows.css` `card.css` `shapes.ts` `shared.ts` |

`demo*`, `check*` and `ready.json` are not needed in your project.

## What it cannot do

- It is a card of at least 340 px. Narrower was never drawn.
- Corner, Niche and Rise are for two to six items, and Corner and Rise on a narrow card for up to four. For a long list take one of the others: from seven items on their lines get lower.
- It does not search, fold or group. A list of fifty is a different part.
- For radios that are `required`, the browser shows its own message.
- The prices are only added up. Tax, discounts and quantities are yours to work out.
