'use client';

import type { CSSProperties, ReactNode } from 'react';
import { clamp, countWords, endWords, fix, widthOf } from './drawing';
import { Empty, Words, buttonOf } from './shared';
import type { BarSpread, BarSpreadProps } from './shared';
import './everyday.css';

/** The card of the three everyday designs. `aside` stands at the right of the title, or below it where there is little room. */
export function EverydayCard({ chart, name, height, aside, children }: { chart: BarSpread; name: string; height: number; aside?: string; children: ReactNode }) {
  const { id, props, groups } = chart;
  return (
    <section className={`bar-spread bar-spread-everyday bar-spread-${name}`} aria-labelledby={id}>
      <div className="bar-spread-card">
        <header className="bar-spread-top">
          <h3 id={id}>{props.title}</h3>
          {aside && groups.length > 0 && <p className="bar-spread-share">{aside}</p>}
        </header>
        {groups.length ? children : <Empty chart={chart} height={height} />}
      </div>
    </section>
  );
}

/** Pixels for a count above its column, and for the sizes below. */
const head = 30;
const foot = 30;

type ColumnsProps = {
  chart: BarSpread;
  height: number;
  /** Pixels between two columns. */
  gap: number;
  /** Pixels a count leaves free in its column. */
  free: number;
  /** Where the name of the chosen group covers the line of the sizes. */
  taken?: [number, number];
  children?: ReactNode;
};

/** How large the counts are written: all of them, and the chosen one. */
export function countSizes({ width, top }: BarSpread) {
  if (width < 440) return top < 1000 ? [14, 16] : [13, 13];
  return top < 1000 ? [16, 20] : [15, 16];
}

/** The count of each group as the drawing can show it in `room` pixels, or undefined where it has none. */
export function countsIn(chart: BarSpread, room: number) {
  const { groups, at } = chart;
  if (!groups.length) return [];
  const [size, large] = countSizes(chart) as [number, number];
  const spotOf = (i: number, size: number, room: number) => ({ i, x: i, y: 0, room, size, tone: 'card' as const });
  // The chosen one is larger where it has room for that
  const own = [large, size].map((size) => countWords(chart, at, [spotOf(at, size, room)])[0]?.size).find((one) => one) ?? size;
  let words = countWords(chart, at, groups.map((_, i) => spotOf(i, i === at ? own : size, room)));
  // If it has no room at all it stands there alone, a little wider than its column
  if (!words.some(({ x }) => x === at)) words = [40, Infinity].map((room) => countWords(chart, at, [spotOf(at, large, room)])).find(({ length }) => length) ?? [];
  return groups.map(({ value }, i) => (value !== null ? words.find(({ x }) => x === i) : i === at || words.length > 1 ? { text: '–', size } : undefined));
}

/** All groups as columns beside each other. The sizes stand where two of them meet. */
export function Columns({ chart, height, gap, free, taken, children }: ColumnsProps) {
  const { groups, top, at, width, props, total, setPlot } = chart;
  const tall = Math.max(40, height - head - foot);
  const pitch = width / groups.length;
  const counts = countsIn(chart, pitch - free);
  const ends = endWords(chart, at, (i) => (i + 1) * pitch, { y: height - 11, size: width < 440 ? 13 : 15, edge: 0, taken });
  return (
    <div ref={setPlot} className="bar-spread-plot" style={{ height, '--gap': `${fix(clamp(0, gap, pitch * 0.2))}px` } as CSSProperties} role="group" dir="ltr" aria-label={`${props.title}, ${total}`}>
      {children}
      {groups.map(({ value, size }, i) => (
        <button key={i} className={`bar-spread-column${i === at ? ' is-on' : ''}`} style={{ left: fix(i * pitch), width: fix(pitch), height: height - foot }} {...buttonOf(chart, i, true)}>
          <span className={`bar-spread-bar${size ? '' : value === null ? ' is-missing' : ' is-nothing'}`} data-group={i} style={{ height: fix((size / top) * tall) }} />
          {counts[i] && (
            <b className="bar-spread-count" style={{ fontSize: counts[i].size }}>
              {counts[i].text}
            </b>
          )}
        </button>
      ))}
      <Words words={ends} />
    </div>
  );
}

/** How wide the count of the chosen group is above its column. */
export const ownCount = (chart: BarSpread, room: number) => {
  const count = countsIn(chart, room)[chart.at];
  return count ? widthOf(count.text, count.size) : 0;
};

export type { BarSpreadProps };
