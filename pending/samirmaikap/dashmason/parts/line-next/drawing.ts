/** The shapes of Soft, Sheet and Two-tone, from amounts to paths. Nothing in here knows about React, words or colours. */
import type { Moment } from './data';

type Spot = { x: number; y: number };

/** One bend between two spots: where it starts, what pulls it, where it ends. */
type Bend = [Spot, Spot, Spot, Spot];

/** The next round number above a value. */
function roundUp(value: number): number {
  if (value <= 0) return 0;
  const size = 10 ** Math.floor(Math.log10(value));
  return Number((([1, 1.2, 1.6, 2, 3, 4, 5, 6, 8].find((step) => step * size >= value) ?? 10) * size).toPrecision(3));
}

/** From zero to the next round number over the highest amount, and under the lowest one if that is below zero. */
export function makeScale(moments: Moment[]) {
  const top = roundUp(Math.max(0, ...moments.map(({ high }) => high)));
  const bottom = -roundUp(-Math.min(0, ...moments.map(({ low }) => low))) || 0;
  const isFlat = top === bottom;
  const y = (amount: number) => (isFlat ? 100 : ((top - amount) / (top - bottom)) * 100);
  return { y, top: isFlat ? undefined : top, bottom: bottom || undefined };
}

export type Scale = ReturnType<typeof makeScale>;

/** A round line through all spots. Between two of them it never leaves the space they span, so it shows no amount that was not there. */
function curveThrough(spots: Spot[]): Bend[] {
  const slopes = spots.slice(1).map(({ x, y }, i) => (y - spots[i]!.y) / (x - spots[i]!.x));
  const slopeAt = (i: number) => {
    const [a, b] = [slopes[i - 1] ?? 0, slopes[i] ?? 0];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  return spots.slice(1).map((to, i) => {
    const from = spots[i]!;
    const third = (to.x - from.x) / 3;
    return [from, { x: from.x + third, y: from.y + slopeAt(i) * third }, { x: to.x - third, y: to.y - slopeAt(i + 1) * third }, to];
  });
}

const write = (...spots: Spot[]) => spots.map(({ x, y }) => `${Number(x.toFixed(2))} ${Number(y.toFixed(2))}`).join(' ');
const forward = (curve: Bend[]) => curve.map(([, a, b, to]) => `C${write(a, b, to)}`).join('');
const backward = (curve: Bend[]) => curve.map(([from, a, b]) => `C${write(b, a, from)}`).reverse().join('');

/** Everything in percent of the width and the height. Every time gets the same room, and its amount stands in the middle of it. */
export function drawBand(moments: Moment[], past: number, { y }: Scale) {
  const room = 100 / moments.length;
  const spot = (i: number, amount: number): Spot => ({ x: (i + 0.5) * room, y: y(amount) });
  const ground = y(0);
  const edge = past * room;
  const last = moments[past - 1];
  /** From the last amount that happened to the end, by one of the three amounts of a time to come. */
  const from = (key: 'amount' | 'low' | 'high') => [...(last ? [spot(past - 1, last.amount)] : []), ...moments.slice(past).map((moment, i) => spot(past + i, moment[key]))];
  const [low, likely, high] = (['low', 'amount', 'high'] as const).map(from) as [Spot[], Spot[], Spot[]];
  const done = moments.slice(0, past).map(({ amount }, i) => spot(i, amount));
  // Without a first bend a line still has a start, and every line runs level to the side of the drawing
  const line = (spots: Spot[], start: Spot, end: Spot) => `M${write(start, spots[0]!)}${forward(curveThrough(spots))}L${write(end)}`;
  const side = (x: number, spots: Spot[], at: number) => ({ x, y: spots.at(at)!.y });
  const hasNext = moments.length > past;
  const begin = past ? likely[0] : hasNext ? side(0, likely, 0) : undefined;
  return {
    /** The solid line, and the area under it, which ends halfway to the first time to come. */
    line: past ? line(done, side(0, done, 0), done.at(-1)!) + (hasNext ? '' : `L${write(side(100, done, -1))}`) : '',
    area: past ? `M${write({ x: 0, y: ground })}L${write(side(0, done, 0), done[0]!)}${forward(curveThrough(done))}${hasNext ? halfWay(curveThrough(likely)[0]!) : `L${write(side(100, done, -1))}`}L${write({ x: edge, y: ground })}Z` : '',
    /** What comes next: the dotted line, the area that is certain, and the band of what is possible. */
    nextLine: hasNext ? line(likely, begin!, side(100, likely, -1)) : '',
    nextArea: hasNext ? `M${write({ x: begin!.x, y: ground })}L${line(low, past ? low[0]! : side(0, low, 0), side(100, low, -1)).slice(1)}L${write({ x: 100, y: ground })}Z` : '',
    band: hasNext
      ? `${line(high, past ? high[0]! : side(0, high, 0), side(100, high, -1))}L${write(side(100, low, -1), low.at(-1)!)}${backward(curveThrough(low))}${past ? '' : `L${write(side(0, low, 0))}`}Z`
      : '',
  };
}

/** The first half of a bend. */
function halfWay([a, b, c, d]: Bend): string {
  const middle = (from: Spot, to: Spot): Spot => ({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 });
  const [ab, bc, cd] = [middle(a, b), middle(b, c), middle(c, d)];
  const [abc, bcd] = [middle(ab, bc), middle(bc, cd)];
  return `C${write(ab, abc, middle(abc, bcd))}`;
}
