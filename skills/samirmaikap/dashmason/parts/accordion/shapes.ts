/** Two decimals are enough for a drawing, and they come out the same on every machine. */
export const round = (value: number) => Math.round(value * 100) / 100;

/** The numbers from 0 up to `count`, without `count` itself. */
export const range = (count: number) => Array.from({ length: count }, (_, index) => index);

export type Box = { x: number; y: number; width: number; height: number };

/** A box with its own radius for each corner: upper left, upper right, lower right, lower left. Always the same strokes, so one box can turn into another. */
export function roundedBox({ x, y, width, height }: Box, a: number, b = a, c = a, d = a) {
  const [left, top, right, bottom] = [x, y, x + width, y + height].map(round) as [number, number, number, number];
  return [
    `M${round(x + a)} ${top}H${round(right - b)}Q${right} ${top} ${right} ${round(top + b)}`,
    `V${round(bottom - c)}Q${right} ${bottom} ${round(right - c)} ${bottom}`,
    `H${round(left + d)}Q${left} ${bottom} ${left} ${round(bottom - d)}V${round(top + a)}Q${left} ${top} ${round(left + a)} ${top}Z`,
  ].join('');
}

/** A corner of an outline: where it is, its radius, and the ways that lead to it and away from it. */
export type Corner = [x: number, y: number, radius: number, come: Way, go: Way];
type Way = 'up' | 'down' | 'left' | 'right';
const WAYS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] } as const;

/** An outline with only right angles and round corners. The same number of corners is always the same strokes, so one can turn into the other. */
export function trace(corners: Corner[]) {
  const strokes = corners.map(([x, y, radius, come, go], index) => {
    const [fromX, fromY] = WAYS[come];
    const [toX, toY] = WAYS[go];
    const at = (along: number, on: number) => `${round(x - fromX * along + toX * on)} ${round(y - fromY * along + toY * on)}`;
    // This much of the radius makes a curve that cannot be told from a part of a circle
    const bend = radius * 0.448;
    return `${index ? 'L' : 'M'}${at(radius, 0)}C${at(bend, 0)} ${at(0, bend)} ${at(0, radius)}`;
  });
  return `${strokes.join('')}Z`;
}
