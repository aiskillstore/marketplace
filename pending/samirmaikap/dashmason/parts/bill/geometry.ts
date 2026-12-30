export type Box = { x: number; y: number; width: number; height: number };
/** With its own corner, where it differs from the others. */
export type Point = [x: number, y: number, corner?: number];

export const short = (value: number) => Number(value.toFixed(2));
export const clamp = (low: number, value: number, high: number) => Math.max(low, Math.min(value, high));
export const add = (values: number[]) => values.reduce((sum, value) => sum + value, 0);

/** A box with its four corners, from the top left one on around. */
export function roundedBox({ x, y, width, height }: Box, a: number, b = a, c = a, d = a) {
  const [right, bottom] = [x + width, y + height];
  return line`M${x + a} ${y}H${right - b}Q${right} ${y} ${right} ${y + b}V${bottom - c}Q${right} ${bottom} ${right - c} ${bottom}H${x + d}Q${x} ${bottom} ${x} ${bottom - d}V${y + a}Q${x} ${y} ${x + a} ${y}Z`;
}

/** A shape with straight sides, all its corners round, the inner ones too. */
export function softShape(points: Point[], corner = 0) {
  const sides = points.map(([x, y, own = corner], i) => {
    const toward = ([otherX, otherY]: Point) => {
      const length = Math.hypot(otherX - x, otherY - y) || 1;
      const part = Math.min(own, length / 2) / length;
      return line`${x + (otherX - x) * part} ${y + (otherY - y) * part}`;
    };
    return `${i ? 'L' : 'M'}${toward(points.at(i - 1)!)}${line`Q${x} ${y} `}${toward(points[(i + 1) % points.length]!)}`;
  });
  return `${sides.join('')}Z`;
}

type Ring = { center: Point; outer: number; inner: number };

/** A place on a circle. Angles count from the right, against the clock. */
export const onCircle = ([x, y]: Point, radius: number, angle: number) => line`${x + radius * Math.cos(angle)} ${y - radius * Math.sin(angle)}`;

/** A piece of a ring that lies flat on what is inside it. Only its outer corners can be round: the one at `from`, and the one at `to`. */
export function ringPiece({ center, outer, inner }: Ring, from: number, to: number, corners: [number, number] = [0, 0]) {
  const at = (radius: number, angle: number) => onCircle(center, radius, angle);
  const [start, end] = corners.map((corner) => Math.min(corner, ((to - from) * outer) / 2.05)) as [number, number];
  return [
    `M${at(outer, to - end / outer)}`,
    line`A${outer} ${outer} 0 0 1 `,
    at(outer, from + start / outer),
    `Q${at(outer, from)} ${at(outer - start, from)}`,
    `L${at(inner, from)}`,
    line`A${inner} ${inner} 0 0 0 `,
    at(inner, to),
    `L${at(outer - end, to)}`,
    `Q${at(outer, to)} ${at(outer, to - end / outer)}Z`,
  ].join('');
}

/** A band that runs from one upright edge to another in a soft curve. */
export function band([x0, y0]: Point, height0: number, [x1, y1]: Point, height1: number) {
  const middle = (x0 + x1) / 2;
  return line`M${x0} ${y0}C${middle} ${y0} ${middle} ${y1} ${x1} ${y1}V${y1 + height1}C${middle} ${y1 + height1} ${middle} ${y0 + height0} ${x0} ${y0 + height0}Z`;
}

/** Shares a room out by value, but nobody gets less than their least. Where nobody is short it is exact. */
export function shareOut(values: number[], room: number, least: number[] | number) {
  const leastOf = (i: number) => (typeof least === 'number' ? least : least[i]!);
  const shares = values.map(() => 0);
  let open = values.map((_, i) => i);
  let left = room;
  while (open.length) {
    const sum = add(open.map((i) => values[i]!));
    const shareOf = (i: number) => (sum ? (values[i]! / sum) * left : left / open.length);
    const low = open.filter((i) => shareOf(i) < leastOf(i));
    if (!low.length || low.length === open.length) {
      const needed = add(low.map(leastOf));
      for (const i of open) shares[i] = low.length ? (leastOf(i) / needed) * left : shareOf(i);
      break;
    }
    for (const i of low) {
      shares[i] = leastOf(i);
      left -= leastOf(i);
    }
    open = open.filter((i) => !low.includes(i));
  }
  return shares;
}

/** The same in whole pixels, so that no light shows between two pieces that touch. Gives where each begins and how long it is. */
export function sliceUp(values: number[], room: number, least: number[] | number, start = 0) {
  let end = start;
  return shareOut(values, room, least).map((size): [number, number] => {
    const from = Math.round(end);
    end += size;
    return [from, Math.round(end) - from];
  });
}

/** Writes numbers into a path with two decimals at most. */
export function line(texts: TemplateStringsArray, ...numbers: number[]) {
  return texts.reduce((path, text, i) => `${path}${short(numbers[i - 1]!)}${text}`);
}
