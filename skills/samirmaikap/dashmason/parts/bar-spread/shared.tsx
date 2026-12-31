'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react';
import { readGroups } from './data';
import type { BarSpreadProps } from './data';
import { fix, widest } from './drawing';
import type { Word } from './drawing';
import './shared.css';

export type { BarSpreadLabels, BarSpreadProps, SizePoint } from './data';

/** Until the width is known, and on the server, the smallest one a chart is made for. */
const smallest = 340;

/** Everything the designs need: the groups, their words, the room there is and the group somebody chose. */
export function useBarSpread(props: BarSpreadProps) {
  const id = useId();
  const [plot, setPlot] = useState<HTMLElement | null>(null);
  const [width, setWidth] = useState(smallest);
  const [chosen, choose] = useState<number | null>(null);

  useEffect(() => {
    if (!plot) return;
    const observer = new ResizeObserver(() => {
      // In a closed tab nothing has a size. The last one stays, so the chart is right in the moment the tab opens
      if (plot.offsetWidth) setWidth(plot.offsetWidth);
    });
    observer.observe(plot);
    return () => observer.disconnect();
  }, [plot]);

  const data = useMemo(() => readGroups(props), [props]);
  return { ...data, props, id, setPlot, width, choose, at: chosen !== null && chosen < data.groups.length ? chosen : data.rest };
}

export type BarSpread = ReturnType<typeof useBarSpread>;

/** Numbers on their way from one place to the next: they start fast and arrive softly. Who asked for less motion sees them arrive at once. */
export function useGlide(target: number[], duration: number): number[] {
  const [place, setPlace] = useState(target);
  const current = useRef(target);
  const key = target.join();

  useEffect(() => {
    const to = key.split(',').map(Number);
    const from = current.current;
    const show = (next: number[]) => {
      current.current = next;
      setPlace(next);
    };
    if (from.join() === key) return;
    if (from.length !== to.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return show(to);
    const start = performance.now();
    let frame = requestAnimationFrame(function step(time) {
      const part = Math.max(0, Math.min(1, (time - start) / duration));
      const eased = 1 - (1 - part) ** 3;
      show(part === 1 ? to : from.map((value, i) => value + (to[i]! - value) * eased));
      if (part < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [key, duration]);

  return place.length === target.length ? place : target;
}

/** What every group's button has. All buttons together take one press of Tab, and the arrow keys walk along them. */
export function buttonOf({ groups, at, choose }: BarSpread, i: number, isDownNext = false) {
  const down = isDownNext ? 1 : -1;
  return {
    type: 'button' as const,
    'aria-label': groups[i]!.spoken,
    'aria-pressed': i === at,
    tabIndex: i === at ? 0 : -1,
    onClick: () => choose(i),
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      const to = { ArrowRight: i + 1, ArrowLeft: i - 1, ArrowDown: i + down, ArrowUp: i - down, Home: 0, End: groups.length - 1 }[event.key];
      if (to === undefined) return;
      event.preventDefault();
      const next = Math.max(0, Math.min(groups.length - 1, to));
      choose(next);
      event.currentTarget.parentElement!.querySelectorAll('button')[next]!.focus({ preventScroll: true });
    },
  };
}

type Piece = { chart: BarSpread };

/** The widest range and the widest share at a size of one pixel. They decide how large all are written, so nothing jumps when another group is chosen. */
export const widestRange = ({ groups }: BarSpread) =>
  ({ '--widest': fix(widest(groups.map(({ range }) => range), 1)), '--widest-share': fix(widest(groups.map(({ share }) => share), 1)) }) as CSSProperties;

/** The card with its title, and the chosen group above the drawing. */
export function Card({ chart, name, children }: Piece & { name: string; children: ReactNode }) {
  const { id, props, groups, at } = chart;
  const group = groups[at];
  return (
    <section className={`bar-spread bar-spread-${name}`} aria-labelledby={id}>
      <div className="bar-spread-card">
        <header className="bar-spread-head">
          <h3 id={id}>{props.title}</h3>
          {group && (
            <>
              <p className="bar-spread-figure" style={widestRange(chart)}>
                {group.range}
              </p>
              <p className="bar-spread-share">{group.share}</p>
            </>
          )}
        </header>
        {children}
      </div>
    </section>
  );
}

export function Empty({ chart, height }: Piece & { height: number }) {
  return (
    <p className="bar-spread-empty" style={{ height }}>
      {chart.empty}
    </p>
  );
}

/** One group in the drawing. `front` is higher for what lies in front of the others. */
export type Shape = {
  path: string;
  tone: string;
  front?: number;
  /** A soft shadow under it: its path, how far it spreads and how strong it is, from 0 to 1. */
  shade?: { path: string; blur: number; strength: number };
};

/** Where a group can be pressed. */
export type Place = { left: number; top: number; width: number; height: number; borderRadius: string };

export const placeOf = (left: number, top: number, width: number, height: number, borderRadius = '12px'): Place => ({
  left: fix(left),
  top: fix(top),
  width: fix(width),
  height: fix(height),
  borderRadius,
});

type PlotProps = Piece & { height: number; shapes: Shape[]; words: Word[]; places: Place[] };

/** The drawing with its words, and over it one button for each group. */
export function Plot({ chart, height, shapes, words, places }: PlotProps) {
  const { id, props, total, setPlot } = chart;
  const blurs = [...new Set(shapes.flatMap(({ shade }) => (shade ? [shade.blur] : [])))].sort((a, b) => a - b);
  return (
    <div ref={setPlot} className="bar-spread-plot" style={{ height }} role="group" dir="ltr" aria-label={`${props.title}, ${total}`}>
      <div className="bar-spread-drawing" aria-hidden="true">
        {/* SVG filters, because Safari leaves out what CSS does to a part of a drawing */}
        <svg>
          {blurs.map((blur) => (
            <filter key={blur} id={`${id}blur${blur * 10}`} filterUnits="userSpaceOnUse" x="-40" y="-40" width={chart.width + 80} height={height + 80} colorInterpolationFilters="sRGB">
              <feGaussianBlur stdDeviation={blur} />
            </filter>
          ))}
        </svg>
        {/* Each group is a drawing of its own, so one can come to the front without being made anew */}
        {shapes.map(({ path, tone, front, shade }, i) => (
          <svg key={i} style={{ zIndex: front }}>
            {shade?.path && <path className="bar-spread-shade" d={shade.path} filter={`url(#${id}blur${shade.blur * 10})`} opacity={fix(shade.strength)} />}
            <path data-group={i} className={`is-${tone}`} d={path} />
          </svg>
        ))}
      </div>
      <Words words={words} />
      {places.map((place, i) => (
        <button key={i} className="bar-spread-button" style={place} {...buttonOf(chart, i)} />
      ))}
    </div>
  );
}

export function Words({ words }: { words: Word[] }) {
  return (
    <div aria-hidden="true">
      {words.map(({ text, x, y, size, tone, kind }, i) => (
        <span key={i} className={`bar-spread-word is-${kind} is-${tone}`} style={{ left: fix(x), top: fix(y), fontSize: size }}>
          {text}
        </span>
      ))}
    </div>
  );
}
