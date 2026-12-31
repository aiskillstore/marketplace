import type { Entry } from './shared';

/** Where an entry stands in the drawing, in px. */
export type Place = Pick<Entry, 'open'> & {
  /** `none` is the place that says there is nothing yet. */
  state: Entry['state'] | 'none';
  x: number;
  y: number;
  w: number;
  h: number;
  /** How wide its amount is. */
  sum: number;
};
export type Room = {
  width: number;
  height: number;
  rows: Place[];
  /** Where the panel of the open one begins and ends, and how much room its words take. Only Mosaic, Desk and Shelf have one. */
  panel: [top: number, bottom: number];
  words: number;
};
export type Fill = 'todo' | 'open' | 'bad' | 'done';
/** `row` tells whose shape it is, `over` gives it a shadow, `ground` leaves out the fine line around it. */
export type Shape = { fill: Fill; d: string; row?: number; over?: boolean; ground?: boolean };

/** Writes a path with at most two digits after the point. */
export const path = (words: TemplateStringsArray, ...values: number[]) =>
  words.reduce((all, word, i) => `${all}${+(values[i - 1] ?? 0).toFixed(2)}${word}`);

export type Corners = number | [topLeft: number, topRight: number, bottomRight: number, bottomLeft: number];
/** A box from one corner to the other. */
export function box(x: number, y: number, right: number, bottom: number, corners: Corners) {
  const [a, b, c, d] = typeof corners === 'number' ? [corners, corners, corners, corners] : corners;
  return path`M${x + a} ${y}H${right - b}Q${right} ${y} ${right} ${y + b}V${bottom - c}Q${right} ${bottom} ${right - c} ${bottom}H${x + d}Q${x} ${bottom} ${x} ${bottom - d}V${y + a}Q${x} ${y} ${x + a} ${y}Z`;
}

/** Any outline with round corners, inward and outward. */
export const outline = (corners: [x: number, y: number, radius: number][]) =>
  `${corners
    .map(([x, y, radius], i) => {
      const toward = (corner: [number, number, number] | undefined, share: number) => {
        const [dx, dy] = [(corner?.[0] ?? x) - x, (corner?.[1] ?? y) - y];
        const length = Math.hypot(dx, dy) || 1;
        const by = (Math.min(radius, length / 2) * share) / length;
        return path`${x + dx * by} ${y + dy * by}`;
      };
      const [before, after] = [corners.at(i - 1), corners[(i + 1) % corners.length]];
      return `${i ? 'L' : 'M'}${toward(before, 1)}C${toward(before, 0.45)} ${toward(after, 0.45)} ${toward(after, 1)}`;
    })
    .join('')}Z`;

type Bar = [left: number, right: number, end: number];
/**
 * An entry that goes on into its panel, as one outline: `one` runs from its end to `joint`, `two` from there to its own end.
 * Where one is wider than the other the corner turns inward and runs round the corner of the neighbour. A closed entry has two parts of the same width, so it can grow.
 */
export function joined([left, right, top]: Bar, joint: number, [from, to, bottom]: Bar, corner: (x: number, y: number) => number) {
  const inner = (step: number, side: number) => (Math.abs(step) < 1 ? 0 : step * side > 0 ? 14 : 8);
  return outline([
    [left, top, corner(left, top)],
    [right, top, corner(right, top)],
    [right, joint, inner(to - right, 1)],
    [to, joint, inner(to - right, -1)],
    [to, bottom, corner(to, bottom)],
    [from, bottom, corner(from, bottom)],
    [from, joint, inner(left - from, -1)],
    [left, joint, inner(left - from, 1)],
  ]);
}
/** The four corners of the whole drawing are rounder than the others. */
export const cornersOf =
  ({ width, height }: Room) =>
  (x: number, y: number) =>
    (x < 2 || x > width - 2) && (y < 2 || y > height - 2) ? (width < 360 ? 16 : 22) : 8;

export const needs = (row?: Place) => row !== undefined && (row.state === 'todo' || row.state === 'bad');
export const fillOf = ({ state, open }: Place): Fill => (state === 'none' ? 'done' : open && state !== 'bad' ? 'open' : state);

/** What a row has to know about its neighbours. */
export type Among = { top: number; bottom: number; first: boolean; last: boolean; above?: Place; below?: Place; sameAbove: boolean; sameBelow: boolean };
/** One shape for each row. They always have the same commands, so a change of state can glide. */
export const each = ({ rows }: Room, draw: (row: Place, among: Among) => string, over?: boolean): Shape[] =>
  rows.map((row, i) => {
    const [above, below] = [rows[i - 1], rows[i + 1]];
    const same = (other?: Place) => other !== undefined && needs(other) === needs(row);
    const among = { top: row.y, bottom: row.y + row.h, first: !above, last: !below, above, below, sameAbove: same(above), sameBelow: same(below) };
    return { fill: fillOf(row), d: draw(row, among), row: i, over };
  });

/** The tab of "1 new" with a foot that runs into the shape under it. */
export const foot = (x: number, right: number, down: number) =>
  path`M${x - 10} 0Q${x} 0 ${x} -10V-26Q${x} -38 ${x + 12} -38H${right - 12}Q${right} -38 ${right} -26V${down}H${x - 10}Z`;
