/** Shapes and places in the drawing, in pixels from its upper left corner. No React in here. */

/** Two decimals are enough for a drawing, and they come out the same on every machine. */
export const fix = (value: number) => Number(value.toFixed(2));

type Spot = [x: number, y: number];

const polygon = (spots: Spot[]) => `M${spots.map(([x, y]) => `${fix(x)} ${fix(y)}`).join('L')}Z`;

/** Even steps from one number to another, with both ends. */
const steps = (from: number, to: number, count: number) => Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);

/** About how many pixels a text needs. It is known before the first drawing, also on a server. */
export function widthOf(text: string, size: number, isBold = false): number {
  const letters = [...text].reduce((sum, letter) => {
    if (/[\s.,:;'’|!ijlI]/.test(letter)) return sum + 0.27;
    if (letter > '\u2e7f') return sum + 1.05;
    if (/[mwMW%@]/.test(letter)) return sum + (letter === 'W' ? 1 : 0.86);
    if (/[-−()frt]/.test(letter)) return sum + 0.38;
    return sum + (/[A-Z€]/.test(letter) ? 0.68 : /\d/.test(letter) ? 0.6 : 0.56);
  }, 0);
  return letters * size * (isBold ? 1.05 : 1);
}

/** How steep a round line is at each value. It never swings past a value, so no share is drawn larger than it was. */
function slopes(values: number[]) {
  const rises = values.slice(1).map((value, i) => value - values[i]!);
  return values.map((_, i) => {
    const [before, after] = [rises[i - 1], rises[i]];
    if (before === undefined || after === undefined) return before ?? after ?? 0;
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  });
}

/** The value of that round line anywhere between the first and the last one. */
function curve(values: number[]): (at: number) => number {
  const slope = slopes(values);
  return (at) => {
    const i = Math.max(0, Math.min(values.length - 2, Math.floor(at)));
    const [from, to] = [values[i]!, values[i + 1] ?? values[i]!];
    const t = Math.max(0, Math.min(1, at - i));
    const [a, b] = [t ** 3, t ** 2];
    return (2 * a - 3 * b + 1) * from + (a - 2 * b + t) * slope[i]! + (3 * b - 2 * a) * to + (a - b) * (slope[i + 1] ?? 0);
  };
}

/**
 * A band between two rows of values, 0 to 1 from the bottom up. It is 100 wide for each step and 100 high,
 * so it can be stretched to any size. One value makes a band as wide as one step.
 */
export function band(lower: number[], upper: number[]) {
  const [low, high] = [lower, upper].map((all) => (all.length === 1 ? [all[0]!, all[0]!] : all)) as [number[], number[]];
  const line = (values: number[], isBack: boolean) => {
    const slope = slopes(values);
    const spot = (i: number, x: number, value: number) => `${fix(i * 100 + x)} ${fix(100 - value * 100)}`;
    const at = (i: number) => spot(i, 0, values[i]!);
    const after = (i: number) => spot(i, 33.33, values[i]! + slope[i]! / 3);
    const before = (i: number) => spot(i, -33.33, values[i]! - slope[i]! / 3);
    const rest = values.slice(1).map((_, i) => i);
    if (!isBack) return `M${at(0)}${rest.map((i) => `C${after(i)} ${before(i + 1)} ${at(i + 1)}`).join('')}`;
    return `L${at(values.length - 1)}${rest.reverse().map((i) => `C${before(i + 1)} ${after(i)} ${at(i)}`).join('')}`;
  };
  return `${line(high, false)}${line(low, true)}Z`;
}

/** Bands that lie on each other in this order, the first one on the floor. */
export function pile(shares: number[][], order: number[]) {
  let lower = shares[0]!.map(() => 0);
  return order.map((part) => {
    const upper = lower.map((value, i) => Math.min(1, value + shares[part]![i]!));
    const path = band(lower, upper);
    lower = upper;
    return { part, path };
  });
}

/**
 * Which names show where they do not all have room: every second or third one, counted back from the last,
 * always the chosen one, and the first one where it has room. A name at the edge moves in, so it stays inside `width`.
 */
export function nameRow(names: string[], width: number, size: number, chosen: number) {
  const last = names.length - 1;
  const half = names.map((name) => widthOf(name, size, true) / 2 + 7);
  const middles = names.map((_, i) => Math.max(half[i]!, Math.min(width - half[i]!, last ? (i / last) * width : width / 2)));
  const touch = (a: number, b: number) => Math.abs(middles[a]! - middles[b]!) < half[a]! + half[b]!;
  const every = (step: number) => names.map((_, i) => i).filter((i) => (last - i) % step === 0);
  const step = names.map((_, i) => i + 1).find((step) => every(step).every((i, k, row) => k === 0 || !touch(row[k - 1]!, i))) ?? names.length;
  const shown = names.map((_, i) => i === chosen || ((last - i) % step === 0 && !touch(i, chosen)));
  const hasFirst = chosen === 0 || !touch(0, chosen);
  return middles.map((x, i) => ({ x, isShown: i === 0 ? hasFirst : shown[i]! && (i === chosen || !hasFirst || !touch(0, i)) }));
}

/** How a part has its words: amount over name, both on one line, only the amount, or none at all. The last two have their name in the row under the drawing. */
export type Words = 'two' | 'one' | 'bare' | 'out';

type DomeInput = {
  /** The width of the card, and the largest height of the dome. */
  width: number;
  height?: number;
  names: string[];
  /** One row for each part, 0 to 1 for each moment. */
  shares: number[][];
  /** The shares of the last moment, written. */
  percents: string[];
  first: string;
  last: string;
};

const TURN = 2 * Math.PI;
/** The first part begins a little below three o'clock. */
const START = (9 * Math.PI) / 180;

/** Dome: the first moment is the hub, the last one the rim. An angle is a share, at every distance from the middle. */
export function dome({ width, height = 380, names, shares, percents, first, last }: DomeInput) {
  const radius = Math.max(0, Math.min(190, width / 2 - 22, height / 2));
  const isWide = width >= radius * 2 + 252;
  const count = shares[0]?.length ?? 1;
  const hub = Math.min(radius / 2.5, Math.max(18, (radius * 21) / 190, widthOf(count > 1 ? first : last, 13) / 2 + 6));
  const middle: Spot = [isWide ? Math.max(width / 2, width - 36 - radius) : width / 2, (isWide ? 36 : 0) + radius];
  const edges = [...names, ''].map((_, i) => curve(shares[0]!.map((_, at) => (i === names.length ? 1 : shares.slice(0, i).reduce((sum, row) => sum + row[at]!, 0)))));
  const end = Math.max(1, count - 1);

  /** Everything below counts from 0 in the hub to 1 at the rim. */
  const far = (out: number) => hub + out * (radius - hub);
  const edge = (part: number, out: number) => edges[part]!(out * end);
  const spot = (out: number, share: number, more = 0): Spot => {
    const angle = START + share * TURN + (far(out) ? more / far(out) : 0);
    return [middle[0] + Math.cos(angle) * far(out), middle[1] + Math.sin(angle) * far(out)];
  };

  /** Where to stop along a border: more often between two moments that differ much, so a jump stays a round line. */
  const stops = (part: number) =>
    count < 2
      ? [0, 1]
      : [0, ...Array.from({ length: end }, (_, i) => i).flatMap((i) => {
          const more = Math.min(60, 6 + Math.ceil(Math.abs(edges[part]!(i + 1) - edges[part]!(i)) * 120));
          return steps(0, 1, more).slice(1).map((step) => (i + step) / end);
        })];

  /** How much light the picture has here, see dome.tsx. White words keep away from the bright spot. */
  const light = (x: number, y: number) => 0.3 - (0.27 * Math.hypot(x - middle[0] + 0.24 * radius, y - middle[1] + 0.4 * radius)) / (0.702 * radius);
  const isDark = (part: number) => part % 5 === 0 || part % 5 === 4;

  /** Do these words lie on their own part? Asked for points all round their box. */
  const fits = (part: number, [x, y]: Spot, wide: number, high: number) => {
    const [left, right, top, bottom] = [x - wide / 2, x + wide / 2, y - high / 2, y + high / 2];
    const sides: Spot[] = [...steps(left, right, 12).flatMap((x): Spot[] => [[x, top], [x, bottom]]), ...steps(top, bottom, 6).flatMap((y): Spot[] => [[left, y], [right, y]])];
    return sides.every(([x, y]) => {
      const away = Math.hypot(x - middle[0], y - middle[1]);
      if (away > radius - 5 || away < hub + 5 || (isDark(part) && light(x, y) > 0.04)) return false;
      const share = (((Math.atan2(y - middle[1], x - middle[0]) - START) / TURN) % 1 + 1) % 1;
      const out = (away - hub) / (radius - hub);
      const [from, to] = [edge(part, out), edge(part + 1, out)];
      const room = 3 / away / TURN;
      return to - from > 0.999 || (share > from + room && share < to - room);
    });
  };

  const parts = names.map((name, part) => {
    const [from, to] = [edge(part, 1), edge(part + 1, 1)];
    // Parts overlap by 1 px, always under the one that is drawn later, so the card never shines through
    const lap = (out: number) => (part === names.length - 1 ? 0 : Math.min(1, (edge(part + 2, out) - edge(part + 1, out)) * TURN * far(out)));
    const path = polygon([
      middle,
      ...stops(part).map((out) => spot(out, edge(part, out), part ? 0 : -1)),
      ...steps(from, to, 160).map((share) => spot(1, share)),
      ...stops(part + 1).reverse().map((out) => spot(out, edge(part + 1, out), lap(out))),
    ]);
    if (to - from < 1e-6) return { path: shares[part]!.some((share) => share > 1e-6) ? path : '', words: 'out' as Words, at: middle };
    if (names.length === 1) return { path, words: 'two' as Words, at: spot(0.66, 0.2) };

    const [percent, tiny] = [widthOf(percents[part]!, 14, true), widthOf(name, 13)];
    const forms: [Words, number, number][] = [
      ['two', Math.max(widthOf(percents[part]!, 21, true), widthOf(name, 14)), 40],
      ['one', percent + 4 + tiny, 17],
      ['bare', percent, 17],
    ];
    // A small part has its words a little further out
    const small = Math.min(0.4, Math.max(0, 0.8 - 4 * (to - from)));
    const places = [0, 0.2, 0.4, -0.2, 0.6, -0.4, 0.8, -0.6, 1, -0.9, 1.3, -1.2, 1.6, -1.6, 1.9, -2].map((more) => (7.2 + small + more) / 11);
    for (const [words, wide, high] of forms)
      for (const out of places)
        for (const along of [8 / 11, out, 9 / 11]) {
          const at = spot(out, (edge(part, along) + edge(part + 1, along)) / 2);
          if (fits(part, at, wide, high)) return { path, words, at };
        }
    return { path, words: 'out' as Words, at: middle };
  });

  // The last moment is named outside the rim, a little below the middle on the right
  const [angle, half] = [0.78, widthOf(last, 13) / 2];
  const rim = radius + 10.5 + Math.cos(angle) * half + Math.sin(angle) * 9;
  const rimSpot: Spot = [Math.min(middle[0] + Math.cos(angle) * rim, width - 12 - half), middle[1] + Math.sin(angle) * rim];
  const round = ([x, y]: Spot): Spot => [fix(x), fix(y)];
  return {
    parts: parts.map(({ at, ...part }) => ({ ...part, at: round(at) })),
    middle: round(middle),
    radius: fix(radius),
    hub: fix(hub),
    rim: round(rimSpot),
    isWide,
    height: fix(middle[1] + radius + (isWide ? 36 : 40)),
  };
}
