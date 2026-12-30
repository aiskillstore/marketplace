/** Flat shapes, in pixels or miles: points, boxes, and the paths made of them. No React in here. */

export type Point = [x: number, y: number];
export type Box = { left: number; top: number; right: number; bottom: number };

/** One decimal is enough for a drawing, and it comes out the same on every machine. */
export const short = (value: number) => Math.round(value * 10) / 10;

export const clamp = (value: number, lowest: number, highest: number) => Math.max(lowest, Math.min(highest, value));

export const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** The point that lies this far from `a` on the way to `b`. */
export function toward(a: Point, b: Point, far: number): Point {
  const part = far / (distance(a, b) || 1);
  return [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part];
}

/** The length of a line with corners. */
export const lengthOf = (line: Point[]) => line.slice(1).reduce((sum, point, i) => sum + distance(line[i]!, point), 0);

/* ---- Boxes ---- */

export const boxAround = ([x, y]: Point, width: number, height: number): Box => ({
  left: x - width / 2,
  top: y - height / 2,
  right: x + width / 2,
  bottom: y + height / 2,
});

export function boxOf(points: Point[]): Box {
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
  return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
}

export const middleOf = (box: Box): Point => [(box.left + box.right) / 2, (box.top + box.bottom) / 2];

/** The corners of a box, the middle of its sides, and its own middle. */
export function ninePoints({ left, top, right, bottom }: Box): Point[] {
  const [x, y] = middleOf({ left, top, right, bottom });
  return [left, x, right].flatMap((across) => [top, y, bottom].map((down): Point => [across, down]));
}

/** Whether two boxes lie on each other, or nearer to each other than `gap`. */
export const touches = (a: Box, b: Box, gap = 0) =>
  a.left < b.right + gap && a.right > b.left - gap && a.top < b.bottom + gap && a.bottom > b.top - gap;

export const contains = (outer: Box, inner: Box) =>
  inner.left >= outer.left && inner.top >= outer.top && inner.right <= outer.right && inner.bottom <= outer.bottom;

/** How far a point is from a box. 0 inside it. */
export const gapTo = (box: Box, [x, y]: Point) =>
  Math.hypot(Math.max(box.left - x, 0, x - box.right), Math.max(box.top - y, 0, y - box.bottom));

/* ---- Shapes: closed, corner by corner ---- */

export function isInside(shape: Point[], [x, y]: Point) {
  let inside = false;
  shape.forEach((a, i) => {
    const b = shape.at(i - 1)!;
    if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) inside = !inside;
  });
  return inside;
}

/** What is left of a shape on one side of a straight line: every point with x * across + y * down up to `limit`. */
export function cutOff(shape: Point[], [across, down]: Point, limit: number): Point[] {
  return shape.flatMap((from, i) => {
    const to = shape[(i + 1) % shape.length]!;
    const [a, b] = [from, to].map(([x, y]) => x * across + y * down - limit) as [number, number];
    const kept = a <= 0 ? [from] : [];
    return a * b < 0 ? [...kept, toward(from, to, (distance(from, to) * a) / (a - b))] : kept;
  });
}

/** Two corners nearer than `least` become one, so that every corner has room to be round. The one that matters less goes. */
export function tidy(shape: Point[], least: number): Point[] {
  const corners = [...shape];
  const weight = (i: number) => {
    const [before, at, after] = [corners.at(i - 1)!, corners[i]!, corners[(i + 1) % corners.length]!];
    return Math.abs((at[0] - before[0]) * (after[1] - before[1]) - (after[0] - before[0]) * (at[1] - before[1]));
  };
  for (let i = 0; i < corners.length && corners.length > 4; ) {
    const next = (i + 1) % corners.length;
    if (distance(corners[i]!, corners[next]!) > least) i++;
    else {
      corners.splice(weight(i) < weight(next) ? i : next, 1);
      i = 0;
    }
  }
  return corners;
}

/* ---- Paths for an SVG ---- */

export const write = ([x, y]: Point) => `${short(x)} ${short(y)}`;

function roundCorner(before: Point, corner: Point, after: Point, radius: number) {
  const room = Math.min(radius, distance(before, corner) / 2, distance(after, corner) / 2);
  return `${write(toward(corner, before, room))}Q${write(corner)} ${write(toward(corner, after, room))}`;
}

/** A closed shape with round corners. */
export function shapePath(shape: Point[], radius: number) {
  const corners = shape.filter((corner, i) => distance(corner, shape[(i + 1) % shape.length]!) > 0.5);
  const parts = corners.map((corner, i) => roundCorner(corners.at(i - 1)!, corner, corners[(i + 1) % corners.length]!, radius));
  return `M${parts.join('L')}Z`;
}

/** An open line with round corners. */
export function linePath(line: Point[], radius: number) {
  const parts = line.map((point, i) => {
    const [before, after] = [line[i - 1], line[i + 1]];
    return before && after ? roundCorner(before, point, after, radius) : write(point);
  });
  return `M${parts.join('L')}`;
}
