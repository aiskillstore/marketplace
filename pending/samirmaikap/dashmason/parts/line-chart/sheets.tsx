'use client';

import { widthOf } from './drawing';
import type { Line, Stretch } from './drawing';
import { Front } from './shared';
import type { LineChart } from './shared';
import './sheets.css';

/** What Folders, Nest, Corner, Lake, Curtain and Stairs share: two sheets of colour, and the mark of the time you are on. */

type Piece = { chart: LineChart };

/** An upright bar at a time, from one height to another in percent. It stops above a name and goes on below it. */
export function Bar({ chart, className, x, from, to }: Piece & Stretch & { className: string; x: number }) {
  const { names, size } = chart;
  const room = (14 / size.height) * 100;
  const inTheWay = names.filter((name) => (Math.abs(name.x - x) / 100) * size.width < widthOf(name.text) / 2 + 7);
  const runs = inTheWay.reduce(
    (parts, { y }) => parts.flatMap(({ from, to }) => [{ from, to: Math.min(to, y - room) }, { from: Math.max(from, y + room), to }]),
    [{ from, to }],
  );
  return runs
    .filter(({ from, to }) => to > from)
    .map(({ from, to }) => <i key={from} className={className} style={{ left: `${x}%`, top: `${from}%`, height: `${to - from}%` }} />);
}

/** Where the shape of a line begins and ends at the time you are on, or nothing where it has no number. */
export function reachOf(chart: LineChart, line: Line): Stretch[] {
  const value = chart.row?.[line];
  if (typeof value !== 'number') return [];
  const { y, ground } = chart[line];
  const far = chart.look.mirrored ? 2 * ground - y(value) : ground;
  return [{ from: Math.min(y(value), far), to: Math.max(y(value), far) }];
}

/** The time you are on: a pale post on the empty card, behind the shapes. */
export function Post({ chart }: Piece) {
  return chart.row && <Bar chart={chart} className="line-post" x={chart.row.x} from={0} to={100} />;
}

/** The same mark where it runs through a shape: a gap. After the last number the gap is as high as the drawing. */
export function Cut({ chart }: Piece) {
  const { row, at, end } = chart;
  const reach = at >= end ? [{ from: 0, to: 100 }] : [...reachOf(chart, 'main'), ...reachOf(chart, 'other')];
  if (!row || !reach.length) return null;
  const from = Math.min(...reach.map((one) => one.from));
  const to = Math.max(...reach.map((one) => one.to));
  return <Bar chart={chart} className="line-cut" x={row.x} from={from} to={to} />;
}

/** What would lie hidden of the main shape, or of lines that cross again and again only the edge. */
export function Hidden({ chart }: Piece) {
  return chart.hidden.length > 1 ? <path className="line-stroke is-main" d={chart.main.line} /> : <Front chart={chart} />;
}

/** The other shape, seen through the main one that lies over it. */
export function Through({ chart: { id, main, other } }: Piece) {
  return (
    <>
      <clipPath id={`${id}-main`}>
        <path d={main.area} />
      </clipPath>
      <path className="line-through" d={other.area} clipPath={`url(#${id}-main)`} />
    </>
  );
}
