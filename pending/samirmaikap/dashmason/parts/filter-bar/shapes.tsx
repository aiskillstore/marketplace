import { useId } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { initials } from './shared';
import type { Entry, Shown } from './shared';

export const round = (value: number) => +value.toFixed(2);

/** A place in the drawing, in px. */
export const place = (x: number, y: number, w: number, h: number): CSSProperties => ({ left: round(x), top: round(y), width: round(w), height: round(h) });

/** Writes a path with at most two digits after the point, so that a server and a browser write the same one. */
export const path = (words: TemplateStringsArray, ...values: (number | string)[]) =>
  words.reduce((all, word, i) => all + (typeof values[i - 1] === 'number' ? round(values[i - 1] as number) : values[i - 1]) + word);

/** Where something stands. Firefox has no box for a line that is not painted. A shape with words along such a line would seem to begin at the corner of the drawing. */
export function boxOf(element: Element) {
  const words = element.querySelector('textPath')?.closest('text');
  const line = words && element.querySelector<SVGPathElement>('path[id]');
  const turn = line?.getScreenCTM();
  if (!line || !turn || line.getBoundingClientRect().width) return element.getBoundingClientRect();
  const { x, y, width, height } = line.getBBox();
  const corners = [[x, y], [x + width, y], [x, y + height], [x + width, y + height]].map(([left, top]) => new DOMPoint(left, top).matrixTransform(turn));
  const [left, right] = [Math.min(...corners.map((corner) => corner.x)), Math.max(...corners.map((corner) => corner.x))];
  const [top, bottom] = [Math.min(words.getBoundingClientRect().top, ...corners.map((corner) => corner.y)), Math.max(...corners.map((corner) => corner.y))];
  return new DOMRect(left, top, right - left, bottom - top);
}

export type Corner = [x: number, y: number, radius?: number];

/** An outline whose corners are all round, inward and outward. */
export function outline(corners: Corner[], radius = 0) {
  const parts = corners.map(([x, y, own = radius], i) => {
    const [before, after] = [corners.at(i - 1), corners[(i + 1) % corners.length]].map((corner = [x, y]) => {
      const length = Math.hypot(corner[0] - x, corner[1] - y);
      return { length, x: length && (corner[0] - x) / length, y: length && (corner[1] - y) / length };
    });
    if (!before || !after) return '';
    const r = Math.min(own, before.length / 2, after.length / 2);
    const on = (side: typeof before, by: number) => path`${x + side.x * by} ${y + side.y * by}`;
    return `${i ? 'L' : 'M'}${on(before, r)}C${on(before, r * 0.4477)} ${on(after, r * 0.4477)} ${on(after, r)}`;
  });
  return `${parts.join('')}Z`;
}

/** A box with round corners: one radius, or four clockwise from the top left. */
export const box = (x: number, y: number, w: number, h: number, radius: number | [number, number, number, number]) => {
  const [a, b, c, d] = typeof radius === 'number' ? [radius, radius, radius, radius] : radius;
  return outline([[x, y, a], [x + w, y, b], [x + w, y + h, c], [x, y + h, d]]);
};

export type Fill = 'deep' | 'deep-2' | 'deep-3' | 'light' | 'pale' | 'mist' | 'bad' | 'card' | 'keep' | 'inner' | 'inner-bad' | 'faint' | 'mix' | 'mix-bad';
export type Ink = 'deep' | 'light' | 'pale' | 'bad' | 'keep' | 'card';
/** What the colours mean: deep is on, light is being changed, pale is off, coral leaves nothing. */
export const FILL = { on: 'deep', now: 'light', off: 'pale', bad: 'bad' } as const satisfies Record<Shown['state'], Fill & Ink>;

/** The drawing: shapes behind, words on them, and what can be pressed in front. */
export function Stage({ height, width, back, front, children }: { height: number; width?: number; back: ReactNode; front?: ReactNode; children?: ReactNode }) {
  const id = useId();
  return (
    <div data-stage style={{ height: round(height), width }}>
      <svg style={{ '--over': `url(#${id})` } as CSSProperties} aria-hidden="true">
        {/* An SVG filter, because Safari leaves out what CSS does to a part of a drawing */}
        <filter id={id} x="-20%" y="-20%" width="140%" height="140%" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
          <feDropShadow data-shade dx="0" dy="1" stdDeviation="5" />
        </filter>
        {back}
      </svg>
      {front ? <svg data-front>{front}</svg> : null}
      {children}
    </div>
  );
}

export type Lay = 'row' | 'left' | 'right' | 'middle' | 'center' | 'spine' | 'free';
export const Words = ({ at, ink, lay = 'row', pad, lane, children, ...more }: { at: CSSProperties; ink?: Ink; lay?: Lay; pad?: number | string; lane?: boolean; children: ReactNode; 'aria-hidden'?: boolean; 'data-full'?: string }) => (
  <div data-ink={ink} data-lay={lay} data-lane={lane} style={{ ...at, padding: pad }} {...more}>{children}</div>
);

/** One row as a round with its initials. */
export const Seed = ({ x, y, r, entry: { name, id }, tone }: { x: number; y: number; r: number; entry: Entry; tone: Tone }) => (
  <g data-seed={tone} data-tip={[name, id].filter(Boolean).join(', ')}>
    <circle cx={round(x)} cy={round(y)} r={round(r)} />
    {r >= 14 && <text x={round(x)} y={round(y + Math.max(4.6, r * 0.27))} fontSize={round(Math.max(13, r * 0.76))}>{initials(name)}</text>}
  </g>
);
/** What the round lies on. An `answer` lies on the card. */
export type Tone = 'answer' | 'deep' | 'mix' | 'light' | 'bad' | 'pale' | 'outside';
