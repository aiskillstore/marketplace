# Avatar

In this project: Soft, Sheet and Two-tone. A design with another name that this guide speaks of is not in it. To look at: https://dashmason.com/avatar

Three designs that show who works on something: a team, one of them in front, and who is here, away or only invited. All take the same props, so you change the design by changing one import.

- `AvatarSoft`: round faces that overlap. The one you press stands large above them.
- `AvatarSheet`: everybody on one sheet. The one you press comes forward.
- `AvatarTwoTone`: faces side by side like tiles. The one you press is joined to the name.

## Use it

Copy `theme.css` and this folder into your project, and load `theme.css` once.

```tsx
import { AvatarSoft } from './avatar/soft';

<AvatarSoft
  title="Order #4824"
  items={[
    { value: 'mira', label: 'Mira Okafor', role: 'Owner', state: 'here', photo: '/people/mira.jpg' },
    { value: 'dev', label: 'Dev Patel', role: 'Packing', state: 'away' },
  ]}
  onSelect={(value) => show(value)}
/>;
```

Without a photo you see the initials. For a drawn person: `import { faces } from './avatar/faces'` and `face: faces.mira`.

In a table cell or beside a name: `<AvatarSoft size="small" title="Order #4824" items={people} />`.

Your own colour: set `--ui-brand` on `<html>`, or on any element that also has `data-theme`. Dark: `data-theme="dark"`.

What each design needs beside `theme.css`:

| Design | Files |
| --- | --- |
| Soft | `soft.tsx`, `soft.css`, `round.css`, `card.tsx`, `card.css`, `shared.tsx`, `shared.css` |
| Sheet | `sheet.tsx`, `sheet.css`, `round.css`, `card.tsx`, `card.css`, `shared.tsx`, `shared.css` |
| Two-tone | `two-tone.tsx`, `two-tone.css`, `card.tsx`, `card.css`, `shared.tsx`, `shared.css` |

`faces.tsx` holds twelve drawn people, and `face(…)` to make more. You only need it if you use them. The files that begin with `demo` or `check` are not needed in your project.

## Props

| Prop | Type | Default | What it does |
| --- | --- | --- | --- |
| `title` | `string` | needed | What these people work on. |
| `items` | `AvatarItem[]` | needed | The people, see below. No two may have the same value. |
| `selected`, `defaultSelected`, `onSelect` | `string`, `(value) => void` | the first person | Who stands in front. |
| `open`, `defaultOpen`, `onOpenChange` | `boolean`, `(open) => void` | `false` | Whether the people behind the "+6" are shown. With `size="small"`: whether the list of everybody is open. |
| `size` | `'large' \| 'small'` | `'large'` | `small` is a picture of 44 px with the names beside it. In Soft, Sheet and Two-tone it is a whole row. |
| `children` | `ReactNode` | none | With `size="small"`: what stands at the end of the row, such as a number and an amount. |
| `labels` | `Partial<AvatarLabels>` | English | The words the avatars write themselves, such as "here now" and "{count} people". |

One person in `items`:

| Key | What it is |
| --- | --- |
| `value`, `label` | A key of your own, and the whole name. |
| `role` | What this person does. |
| `state` | `'here'`, `'away'` or `'invited'`. Leave it out for everybody if you do not know it, and nothing is said about it. |
| `photo` | An address of a picture. A person who is only invited shows no photo. |
| `face` | A drawn person from `faces.tsx`. A `photo` comes first. |
| `color` | The ground behind this person in the first seven: `1` to `5` for `--ui-c1` to `--ui-c5`, `6` for a pale coral. Without it they take turns. |

`selected` and `open` can be left to the avatars, or held by you. Hand in `selected` and it only changes when you change it.

## Keys

Tab stops once, at the one you are on. Arrows, Home and End go from one to the next in the order of your list. Then comes the "+6": Enter opens it. In the first seven it is a list, in which arrows go up and down and Escape closes it.

## Good to know

- Whoever is away is tinted in two colours of your theme, a photo too. Beside photos and initials a moon says away and an envelope says invited.
- The initials stay until a photo is there, and when it does not load. Two people with the same initials: the second one gets "May" instead of "MO".
- On a wide card fit seven people, on a phone 4 in Arches, 5 in Hand, Crowd, Cells and Bend, 6 in Arc and Hills. The others are behind the "+6". Crowd and Hills have at most three places for people who are here, and Hills three for people who are away. Soft, Sheet and Two-tone show five.
- The first seven are made for a card of 300 px and more, and change to their wide drawing at 616 px. Soft, Sheet and Two-tone are made for 340 to 640 px.
- Small, the first seven need a cell of 168 px. Give Arc 184 px from a hundred people on.
- Several small rows of Sheet, one directly after the other, join to one sheet.

## What it cannot do

- Show more than one person in front, or add and remove people.
- Show names in Crowd for whoever stands behind, and in Arc for whoever sits round. A press shows them.
- Be larger than small and smaller than large: there are two sizes.
- Know who is here. You hand in `state`, and hand it in again when it changes.
