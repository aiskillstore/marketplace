/** The shapes of the seven drawings, as paths. */

export type Box = { x: number; y: number; width: number; height: number };
export type Point = [x: number, y: number];

/** Two digits are enough for the eye, and a server and a browser agree on them. */
export const round = (value: number) => Number(value.toFixed(2));
export const at = ([x, y]: Point) => `${round(x)} ${round(y)}`;

/** A shape with straight sides and round corners. A corner may have a radius of its own, and never takes more than half of a side. */
export function polygon(points: (Point | [...Point, radius: number])[], radius: number) {
  const corners = points.map(([x, y, own = radius], i) => {
    const [before, after] = [points.at(i - 1)!, points[(i + 1) % points.length]!].map(([toX, toY]) => {
      const length = Math.hypot(toX - x, toY - y) || 1;
      return { length, x: (toX - x) / length, y: (toY - y) / length };
    }) as [Side, Side];
    const size = Math.min(own, before.length / 2, after.length / 2);
    const on = (side: Side, part: number): Point => [x + side.x * size * part, y + side.y * size * part];
    return `${at(on(before, 1))}C${at(on(before, 0.45))} ${at(on(after, 0.45))} ${at(on(after, 1))}`;
  });
  return `M${corners.join('L')}Z`;
}
type Side = { length: number; x: number; y: number };

/** The four corners in the order of a clock, beginning at the top left. */
export type Corners = [number, number, number, number];
export function box({ x, y, width, height }: Box, radius: number | Corners) {
  const [a, b, c, d] = typeof radius === 'number' ? [radius, radius, radius, radius] : radius;
  return polygon([[x, y, a], [x + width, y, b], [x + width, y + height, c], [x, y + height, d]], 0);
}

/** A spot on a circle. 0 degrees is at the top, and it goes with the clock. */
export const onCircle = ([x, y]: Point, radius: number, degrees: number): Point => [
  x + radius * Math.sin((degrees * Math.PI) / 180),
  y - radius * Math.cos((degrees * Math.PI) / 180),
];

export const disc = ([x, y]: Point, radius: number) => {
  const [r, d] = [round(radius), round(radius * 2)];
  return `M${at([x - radius, y])}a${r} ${r} 0 1 1 ${d} 0a${r} ${r} 0 1 1 ${-d} 0Z`;
};

/** A whole ring. Its inside turns the other way, so it stays empty. */
export const hoop = ([x, y]: Point, inside: number, outside: number) => {
  const [r, d] = [round(inside), round(inside * 2)];
  return `${disc([x, y], outside)}M${at([x - inside, y])}a${r} ${r} 0 1 0 ${d} 0a${r} ${r} 0 1 0 ${-d} 0Z`;
};

/** A part of a ring with round corners, from one angle to another. */
export function ring(centre: Point, inside: number, outside: number, from: number, to: number, radius: number) {
  const corner = Math.min(radius, (outside - inside) / 2, (((to - from) * Math.PI) / 360) * inside);
  const [inner, outer] = [inside, outside].map((r) => ((corner / r) * 180) / Math.PI) as [number, number];
  const isLong = to - from > 180 ? 1 : 0;
  const on = (r: number, degrees: number) => at(onCircle(centre, r, degrees));
  const [r0, r1] = [round(inside), round(outside)];
  return [
    `M${on(outside, from + outer)}A${r1} ${r1} 0 ${isLong} 1 ${on(outside, to - outer)}`,
    `Q${on(outside, to)} ${on(outside - corner, to)}L${on(inside + corner, to)}`,
    `Q${on(inside, to)} ${on(inside, to - inner)}A${r0} ${r0} 0 ${isLong} 0 ${on(inside, from + inner)}`,
    `Q${on(inside, from)} ${on(inside + corner, from)}L${on(outside - corner, from)}`,
    `Q${on(outside, from)} ${on(outside, from + outer)}Z`,
  ].join('');
}

/** The rest of a path that began at (x, y): the surface of something that is filled, over a width. */
export const wave = (x: number, y: number, width: number, height: number) =>
  `C${at([x + width * 0.3, y - height * 1.6])} ${at([x + width * 0.55, y + height * 1.8])} ${at([x + width, y])}`;
