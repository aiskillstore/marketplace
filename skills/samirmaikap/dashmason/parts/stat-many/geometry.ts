export type Point = [x: number, y: number];
/** A closed outline. */
export type Shape = Point[];
export type Circle = { x: number; y: number; radius: number };
export type Size = { width: number; height: number };

export const sum = (values: number[]) => values.reduce((all, value) => all + value, 0);
export const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));
export const range = (count: number) => Array.from({ length: Math.max(0, count) }, (_, i) => i);
/** `count + 1` values from the part 0 to the part 1 of a way. */
export const along = <Value,>(count: number, value: (part: number) => Value) => range(count + 1).map((i) => value(i / count));
export const isInCircle = ([x, y]: Point, circle?: Circle) => circle !== undefined && Math.hypot(x - circle.x, y - circle.y) < circle.radius;

/** Two decimals are enough for a drawing, and they come out the same on every machine. */
export const round = (value: number) => Math.round(value * 100) / 100;

/** Leaves out the points that lie on the line between their neighbours, give or take `slack` pixels. */
function thin(shape: Shape, slack: number) {
  const kept: Shape = [];
  let from = 0;
  shape.forEach((point, i) => {
    const [x, y] = shape[from]!;
    const next = shape[i + 1];
    if (i && next) {
      const [dx, dy] = [next[0] - x, next[1] - y];
      const long = Math.hypot(dx, dy) || 1;
      if (shape.slice(from + 1, i + 1).every(([a, b]) => Math.abs((a - x) * dy - (b - y) * dx) / long < slack)) return;
    }
    kept.push(point);
    from = i;
  });
  return kept;
}

/** The outline for the `d` of a path. */
export const pathOf = (shape: Shape) => `M${thin(shape, 0.04).map(([x, y]) => `${round(x)} ${round(y)}`).join('L')}Z`;

/** The outline as a `clip-path` in per cent of the drawing, so it fits at every size. */
export const clipOf = (shape: Shape, { width, height }: Size) =>
  `polygon(${thin(shape, 0.4).map(([x, y]) => `${round((x / width) * 100)}% ${round((y / height) * 100)}%`).join()})`;

/** Tells of a point whether it lies in the shape. Many points are asked at the same height, so the places where the outline crosses a height are kept. */
export function insideOf(shape: Shape) {
  const crossings = new Map<number, number[]>();
  const crossingsAt = (y: number) => {
    const found = shape.flatMap(([x1, y1], i) => {
      const [x2, y2] = shape[i ? i - 1 : shape.length - 1]!;
      return y1 > y === y2 > y ? [] : [((x2 - x1) * (y - y1)) / (y2 - y1) + x1];
    });
    crossings.set(y, found);
    return found;
  };
  return ([x, y]: Point) => (crossings.get(y) ?? crossingsAt(y)).filter((crossing) => x < crossing).length % 2 === 1;
}

/** Where the shape balances, and how large it is. */
export function centreOf(shape: Shape) {
  let [twice, x, y] = [0, 0, 0];
  shape.forEach(([x1, y1], i) => {
    const [x2, y2] = shape[(i + 1) % shape.length]!;
    const cross = x1 * y2 - x2 * y1;
    twice += cross;
    x += (x1 + x2) * cross;
    y += (y1 + y2) * cross;
  });
  const [first] = shape;
  return twice ? { x: x / twice / 3, y: y / twice / 3, area: Math.abs(twice / 2) } : { x: first?.[0] ?? 0, y: first?.[1] ?? 0, area: 0 };
}

/** The four sides of a box around the shape, `reach` pixels away from it. */
export function boxOf(shape: Shape, reach = 0) {
  const [xs, ys] = [shape.map(([x]) => x), shape.map(([, y]) => y)];
  return { left: Math.min(...xs) - reach, top: Math.min(...ys) - reach, right: Math.max(...xs) + reach, bottom: Math.max(...ys) + reach };
}

/** For every shape the ones that run along it for more than 8 pixels, no further away than `reach`, where the round middle does not cover them. */
export function neighboursOf(shapes: Shape[], { width, height }: Size, reach: number, middle?: Circle) {
  const boxes = shapes.map((shape) => boxOf(shape, reach));
  const found = shapes.map(() => new Set<number>());

  const isNear = ([x, y]: Point, other: Shape) =>
    other.some(([x1, y1], i) => {
      const [x2, y2] = other[(i + 1) % other.length]!;
      const [dx, dy] = [x2 - x1, y2 - y1];
      const part = clamp(((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1), 0, 1);
      return Math.hypot(x1 + dx * part - x, y1 + dy * part - y) < reach;
    });

  shapes.forEach((shape, i) =>
    shapes.forEach((other, j) => {
      const [a, b] = [boxes[i]!, boxes[j]!];
      if (i === j || found[i]!.has(j) || a.left > b.right || b.left > a.right || a.top > b.bottom || b.top > a.bottom) return;
      let long = 0;
      for (let v = 1; v < shape.length && long <= 8; v++) {
        const point = shape[v]!;
        const [x, y] = point;
        const isSeen = x >= 0 && y >= 0 && x <= width && y <= height && !isInCircle(point, middle);
        if (!isSeen || x < b.left || x > b.right || y < b.top || y > b.bottom || !isNear(point, other)) continue;
        long += Math.hypot(x - shape[v - 1]![0], y - shape[v - 1]![1]);
      }
      if (long <= 8) return;
      found[i]!.add(j);
      found[j]!.add(i);
    }),
  );
  return found;
}
