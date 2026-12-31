type Corner = readonly [x: number, y: number, radius: number];

/** A shape with square corners, each rounded by its own radius, inner corners as well. They run clockwise. */
export function rounded(corners: Corner[]) {
  const count = corners.length;
  const parts = corners.map(([x, y, radius], index) => {
    const before = corners[(index + count - 1) % count] as Corner;
    const after = corners[(index + 1) % count] as Corner;
    const half = ([a, b]: Corner) => (Math.abs(a - x) + Math.abs(b - y)) / 2;
    const r = Math.min(radius, half(before), half(after));
    const [inX, inY] = [Math.sign(before[0] - x), Math.sign(before[1] - y)];
    const [outX, outY] = [Math.sign(after[0] - x), Math.sign(after[1] - y)];
    const turns = inY * outX - inX * outY > 0 ? 1 : 0;
    return `L${x + inX * r} ${y + inY * r}A${r} ${r} 0 0 ${turns} ${x + outX * r} ${y + outY * r}`;
  });
  return `${parts.join('').replace('L', 'M')}Z`;
}

export const box = (left: number, top: number, right: number, bottom: number, radius: number) =>
  rounded([[left, top, radius], [right, top, radius], [right, bottom, radius], [left, bottom, radius]]);

export type Grid = {
  columns: number;
  width: number;
  /** The height of a week. */
  row: number;
  /** The room between two weeks, on each side. */
  inset: number;
  radius: number;
};

/** The days from the first to the last as one piece, over as many weeks as it takes. */
export function stretchPath([first, last]: [number, number], { columns, width, row, inset, radius }: Grid) {
  const top = Math.floor(first / columns);
  const bottom = Math.floor(last / columns);
  const left = ((first % columns) * width) / columns;
  const right = (((last % columns) + 1) * width) / columns;
  const begin = (week: number) => week * row + inset;
  const end = (week: number) => (week + 1) * row - inset;

  if (top === bottom) return box(left, begin(top), right, end(top), radius);
  // Two weeks that do not touch
  if (bottom === top + 1 && left >= right) return box(left, begin(top), width, end(top), radius) + box(0, begin(bottom), right, end(bottom), radius);

  const upper: Corner[] = left > 0 ? [[0, begin(top + 1), radius], [left, begin(top + 1), radius]] : [];
  const lower: Corner[] = right < width ? [[width, end(bottom - 1), radius], [right, end(bottom - 1), radius]] : [];
  return rounded([[left, begin(top), radius], [width, begin(top), radius], ...lower, [right, end(bottom), radius], [0, end(bottom), radius], ...upper]);
}
