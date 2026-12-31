/** The shapes, from moments to paths. Nothing in here knows about React, words or colours. */
import { tidy } from './data';
import type { Moment } from './data';

export type Spot = { x: number; y: number };

/** One bend between two spots: where it starts, what pulls it, where it ends. */
type Bend = [Spot, Spot, Spot, Spot];

/** A round line through all spots. Between two of them it never leaves the space they span, so it shows no sum that was not there. */
export function curveThrough(spots: Spot[]): Bend[] {
  const slopes = spots.slice(1).map(({ x, y }, i) => (y - spots[i]!.y) / (x - spots[i]!.x));
  const slopeAt = (i: number) => {
    const [before, after] = [slopes[i - 1] ?? slopes[i]!, slopes[i] ?? slopes[i - 1]!];
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  };
  return spots.slice(1).map((to, i) => {
    const from = spots[i]!;
    const third = (to.x - from.x) / 3;
    return [from, { x: from.x + third, y: from.y + slopeAt(i) * third }, { x: to.x - third, y: to.y - slopeAt(i + 1) * third }, to];
  });
}

const write = (...spots: Spot[]) => spots.map(({ x, y }) => `${Number(x.toFixed(2))} ${Number(y.toFixed(2))}`).join(' ');
const bends = (curve: Bend[]) => curve.map(([, a, b, to]) => `C${write(a, b, to)}`).join('');

/** The space between the line and the ground. */
export function areaPath(curve: Bend[], ground: number): string {
  const [first, last] = [curve[0], curve.at(-1)];
  return first && last ? `M${write({ x: first[0].x, y: ground }, first[0])}${bends(curve)}L${write({ x: last[3].x, y: ground })}Z` : '';
}

/** The bend from its start to a part `t` of its way, 0 to 1. */
function startOf([a, b, c, d]: Bend, t: number): Bend {
  const on = (from: Spot, to: Spot): Spot => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t });
  const [ab, bc, cd] = [on(a, b), on(b, c), on(c, d)];
  const [abc, bcd] = [on(ab, bc), on(bc, cd)];
  return [a, ab, abc, on(abc, bcd)];
}

const distance = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);

/** Leaves out the last pixels of a line, for the round corner that takes their place. */
function shorten(curve: Bend[], length: number): Bend[] {
  const rest = [...curve];
  while (rest.length > 1 && distance(rest.at(-1)![0], rest.at(-1)![3]) < length) length -= distance(rest.at(-1)![0], rest.pop()![3]);
  const last = rest.pop()!;
  let [low, high] = [0, 1];
  for (let i = 0; i < 12; i++) {
    const middle = (low + high) / 2;
    if (distance(startOf(last, middle)[3], last[3]) > length) low = middle;
    else high = middle;
  }
  return [...rest, startOf(last, low)];
}

export type Layer = {
  /** The steps it is made of, both with it. */
  from: number;
  to: number;
  amount: number;
  path: string;
  /** Where the line leaves the layer: the words stand to the right of it. */
  left: number;
  /** Where the words may begin at the earliest. */
  words: number;
  top: number;
  height: number;
};

/** The box around the words at the top of the card: how far to the right and down they reach. */
export type Head = { right: number; bottom: number };

const FREE = 108; // Pixels over the area
const LEAST = 40; // The least height of a layer: two lines of words
const MOST = 4; // The most layers
const CORNER = 16;
export const DOT = 9;

/** Strata: the sum rises on the left, and on the right it lies there in layers, one for each stretch of time. */
export function drawStrata(moments: Moment[], width: number, height: number, head: Head) {
  const last = moments.length - 1;
  const total = moments[last]?.sum ?? 0;
  if (moments.every(({ sum }) => !sum)) return { layers: [], isDown: false, floor: `M0 ${height - 46}H${width}V${height}H0Z` };

  // A total below zero hangs from its zero line. From here on a sum counts in the direction the area grows
  const isDown = total < 0;
  const sign = isDown ? -1 : 1;
  const sums = moments.map(({ sum }) => sum * sign);
  const [low, high] = [Math.min(0, ...sums), Math.max(...sums)];
  const edge = low < 0 ? 14 : 0;
  const x = (i: number) => moments[i]!.x * width * (256 / 480);
  const placeUnder = (top: number) => {
    const scale = (isDown ? height - 28 - top : height - edge - top) / (high - low);
    const y = (sum: number) => (isDown ? top + (sum - low) * scale : height - edge - (sum - low) * scale);
    return { scale, y, curve: curveThrough(sums.map((sum, i) => ({ x: x(i), y: y(sum) }))) };
  };
  let place = placeUnder(isDown ? head.bottom + 18 : FREE);
  // Where the area would run into the words, it starts under them
  const spots = place.curve.flatMap((bend) => Array.from({ length: 21 }, (_, i) => startOf(bend, i / 20)[3]));
  if (!isDown && spots.some((spot) => spot.x < head.right + 12 && spot.y < head.bottom + 8)) place = placeUnder(head.bottom + 18);
  const { scale, y, curve } = place;

  // A layer can only end where no sum before is higher and none after is lower. Then every layer is a real amount
  const ends = [0];
  for (let i = 1; i < last; i++) {
    const isClean = Math.max(...sums.slice(0, i)) <= sums[i]! && Math.min(...sums.slice(i)) >= sums[i]!;
    if (isClean && (sums[i]! - (ends.length > 1 ? sums[ends.at(-1)!]! : 0)) * scale >= LEAST) ends.push(i);
  }
  ends.push(last);
  const from = (i: number) => (i ? sums[ends[i]!]! : 0);
  const rise = (i: number) => sums[ends[i + 1]!]! - from(i);
  while (ends.length > 2 && rise(ends.length - 2) * scale < LEAST) ends.splice(-2, 1);
  // Too many layers: the two smallest neighbours join
  while (ends.length - 1 > MOST) {
    let smallest = 0;
    for (let i = 1; i < ends.length - 2; i++) if (rise(i) + rise(i + 1) < rise(smallest) + rise(smallest + 1)) smallest = i;
    ends.splice(smallest + 1, 1);
  }

  const layers = ends.slice(1).map((end, i): Layer => {
    const start = ends[i]!;
    const isLast = end === last;
    const [ground, top] = [y(from(i)), y(sums[end]!)];
    const line = isLast ? shorten(curve.slice(start), CORNER) : curve.slice(start, end);
    const corner = isLast ? `Q${write({ x: x(end), y: top }, { x: x(end) + CORNER, y: top })}` : '';
    // Every layer goes on a little under the one before it, and out of the card on the right
    const under = i ? ground + 26 * sign : ground + (low < 0 || isDown ? 0 : 1);
    const begin = i ? '' : `M${write({ x: 0, y: under }, { x: 0, y: ground })}L`;
    return {
      from: start,
      to: end - 1,
      amount: tidy(sums[end]! - from(i)) * sign,
      path: `${begin || 'M'}${write(line[0]![0])}${bends(line)}${corner}H${width + 30}V${Number(under.toFixed(2))}H${Number(x(start).toFixed(2))}Z`,
      left: x(end),
      words: x(end) - (x(end) - x(start)) * 0.3,
      top: Math.min(ground, top),
      height: Math.abs(top - ground),
    };
  });
  return {
    layers,
    isDown,
    dot: { x: Math.max(DOT + 6, x(last)), y: y(sums[last]!) },
    zero: low < 0 || isDown ? y(0) : undefined,
  };
}
