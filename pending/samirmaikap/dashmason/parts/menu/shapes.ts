/* All shapes hang downwards from their owner, the button or the row: y = 0 is its lower edge, x = 0 the left side of the menu.
   A menu that opens upwards is the same drawing, turned over. */

export type Stand = {
  /** The menu. */
  width: number;
  /** The owner: its height, its left and its right side. */
  tall: number;
  from: number;
  to: number;
  /** How many actions there are beside the dangerous one. */
  count: number;
  isUp: boolean;
  /** The dangerous one: how wide its name is, and whether something stands under it. */
  last?: { width: number; isTwo: boolean };
  /** The height of its question while it is asked. */
  asking?: number;
};

export type Box = { x: number; y: number; w: number; h: number };
export type Plan = { items: Box[]; last?: Box; question?: Box; /** Where the everyday actions end. */ end: number; height: number };
export type Drawing = {
  body: string;
  items: string[];
  last?: string;
  /** Empty space inside the body. */
  hole?: string;
  /** More ground under the shapes. */
  ground?: string;
  /** Under the icons: all of them, and the dangerous one. */
  rail?: string;
  stub?: string;
  /** Round inside corners of an item towards the one before and the one after. */
  joins?: [string?, string?][];
  cut?: string;
};

const LINE = 44;
export const range = (count: number) => Array.from({ length: count }, (_, at) => at);
const n = (value: number) => Number(value.toFixed(2));

/** A box with its own radius for each corner: top left, top right, bottom right, bottom left. */
export const box = (x: number, y: number, w: number, h: number, a: number, b = a, c = a, d = a) =>
  `M${n(x + a)} ${n(y)}H${n(x + w - b)}Q${n(x + w)} ${n(y)} ${n(x + w)} ${n(y + b)}V${n(y + h - c)}Q${n(x + w)} ${n(y + h)} ${n(x + w - c)} ${n(y + h)}H${n(x + d)}Q${n(x)} ${n(y + h)} ${n(x)} ${n(y + h - d)}V${n(y + a)}Q${n(x)} ${n(y)} ${n(x + a)} ${n(y)}Z`;

/** The owner. Its lower corners are square where the menu hangs from them. */
export const owner = ({ from, to, tall, width }: Stand) => box(from, -tall, to - from, tall, 12, 12, to <= width ? 0 : 12, from >= 0 ? 0 : 12);

/** How the menu meets its owner: round inside corners on both sides. The left start and the right end of an outline. */
export function meet({ from, to, width }: Stand, r: number) {
  const f = 14;
  const start = from < 0 ? `M${-f}-1V0Q0 0 0 ${f}` : from > 0 ? `M${n(from + 1)} ${-f}H${n(from)}Q${n(from)} 0 ${n(from - f)} 0H${r}Q0 0 0 ${r}` : `M0-1V${f}`;
  const end = to > width ? `V${f}Q${width} 0 ${width + f} 0V-1Z` : to < width ? `V${r}Q${width} 0 ${width - r} 0H${n(to + f)}Q${n(to)} 0 ${n(to)} ${-f}H${n(to - 1)}V-1Z` : 'V-1Z';
  return [start, end] as const;
}

export function hang(stand: Stand, h: number, r: number) {
  const [start, end] = meet(stand, r);
  return `${start}V${n(h - r)}Q0 ${n(h)} ${r} ${n(h)}H${stand.width - r}Q${stand.width} ${n(h)} ${stand.width} ${n(h - r)}${end}`;
}

/** The usual list: `top` above the first action, `foot` under the last one, then `gap` before the dangerous one. */
export function list({ width, count, last, asking }: Stand, top: number, foot: number, gap: number, tall = LINE, inset = 0): Plan {
  const end = top + count * LINE + foot;
  const h = asking ?? tall;
  return {
    items: range(count).map((at) => ({ x: inset, y: top + at * LINE, w: width - 2 * inset, h: LINE })),
    last: last && { x: inset, y: end + gap, w: width - 2 * inset, h },
    end,
    height: last ? end + gap + h : end,
  };
}
