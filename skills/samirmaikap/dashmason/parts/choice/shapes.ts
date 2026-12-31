/** One shape of a drawing, from back to front. */
export type Piece = {
  path: string;
  look: 'rest' | 'on' | 'off' | 'body' | 'cell' | 'clear' | 'light' | 'hole';
  /** The item that it belongs to, so that it lights up when somebody points at it. "Select all" is -1. */
  item?: number;
};

const short = (value: number) => Math.round(value * 100) / 100;

/** Puts numbers into a path: path`M ${x} ${y}`. */
export const path = (words: TemplateStringsArray, ...numbers: number[]) => String.raw({ raw: words }, ...numbers.map(short));

/** A box with a radius for each corner. */
export const box = (x: number, y: number, width: number, height: number, topLeft: number, topRight = topLeft, bottomRight = topLeft, bottomLeft = topLeft) =>
  path`M${x + topLeft} ${y}H${x + width - topRight}Q${x + width} ${y} ${x + width} ${y + topRight}V${y + height - bottomRight}Q${x + width} ${y + height} ${x + width - bottomRight} ${y + height}H${x + bottomLeft}Q${x} ${y + height} ${x} ${y + height - bottomLeft}V${y + topLeft}Q${x} ${y} ${x + topLeft} ${y}Z`;

/** x, y, width, height. */
export type Area = [number, number, number, number];
type Point = [number, number];

/**
 * Several areas as one shape: the outline around all of them.
 * `outer` gives the radius of a corner that turns out, `inner` is the radius of one that turns in.
 */
export function outline(areas: Area[], outer: (x: number, y: number) => number, inner: number) {
  // The edges of all areas cut the plane into cells, and every cell is either full or empty.
  const cuts = (side: 0 | 1) => [...new Set(areas.flatMap((area) => [area[side], area[side] + area[side + 2]!]))].sort((a, b) => a - b);
  const [xs, ys] = [cuts(0), cuts(1)];
  const isFull = (column: number, row: number) => {
    const x = (xs[column]! + xs[column + 1]!) / 2;
    const y = (ys[row]! + ys[row + 1]!) / 2;
    return areas.some(([left, top, width, height]) => x > left && x < left + width && y > top && y < top + height);
  };

  // Every side between full and empty, clockwise: from a point to the next one.
  const next = new Map<string, Point>();
  for (let column = 0; column < xs.length - 1; column++)
    for (let row = 0; row < ys.length - 1; row++) {
      if (!isFull(column, row)) continue;
      const [left, right, top, bottom] = [xs[column]!, xs[column + 1]!, ys[row]!, ys[row + 1]!];
      if (!isFull(column, row - 1)) next.set(`${left} ${top}`, [right, top]);
      if (!isFull(column + 1, row)) next.set(`${right} ${top}`, [right, bottom]);
      if (!isFull(column, row + 1)) next.set(`${right} ${bottom}`, [left, bottom]);
      if (!isFull(column - 1, row)) next.set(`${left} ${bottom}`, [left, top]);
    }

  let drawn = '';
  while (next.size) {
    const loop: Point[] = [];
    let key = next.keys().next().value!;
    let point = key.split(' ').map(Number) as Point;
    for (let to = next.get(key); to; to = next.get(key)) {
      next.delete(key);
      loop.push(point);
      point = to;
      key = to.join(' ');
    }
    const around = (list: Point[], index: number) => [list.at(index - 1)!, list[index]!, list[(index + 1) % list.length]!] as const;
    /** Above 0 it turns out, below 0 it turns in, and 0 goes straight on. */
    const turn = ([a, b, c]: readonly [Point, Point, Point]) => (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    const corners = loop.filter((_, index) => turn(around(loop, index)));
    corners.forEach((corner, index) => {
      const three = around(corners, index);
      const [before, , after] = three;
      const isOut = turn(three) > 0;
      const [from, to] = [before, after].map(([x, y]) => Math.hypot(x - corner[0], y - corner[1])) as Point;
      const radius = Math.min(isOut ? outer(...corner) : inner, from / 2, to / 2);
      const towards = ([x, y]: Point, length: number) => path`${corner[0] + ((x - corner[0]) / length) * radius} ${corner[1] + ((y - corner[1]) / length) * radius}`;
      drawn += `${index ? 'L' : 'M'}${towards(before, from)}${path`A${radius} ${radius} 0 0 ${isOut ? 1 : 0} `}${towards(after, to)}`;
    });
    drawn += 'Z';
  }
  return drawn;
}
