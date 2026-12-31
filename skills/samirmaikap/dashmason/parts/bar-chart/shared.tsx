'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react';
import { readBars } from './data';
import type { BarChartProps, Reading } from './data';
import { nameRow, widest, widthOf } from './drawing';
import './shared.css';

export type { BarChartProps, BarLabels, BarPoint, BarSeries } from './data';

type Look = {
  /** The height of the whole drawing in pixels, if the customer sets none and the CSS does not either. */
  height?: number;
  /** How many series it can tell apart. The others are taken together. */
  series?: number;
  /** The width it is drawn with before its real width is known, and on the server. */
  width?: number;
};

/** Until the width is known, and on the server, the smallest one a chart is made for. */
const smallest = 292;

/** Everything the pieces below need: the bars, their words, the room there is and the bar somebody points at. */
export function useBarChart(props: BarChartProps, look: Look = {}) {
  const id = useId();
  const [plot, setPlot] = useState<HTMLElement | null>(null);
  const [width, setWidth] = useState(look.width ?? smallest);
  const [picked, pick] = useState<number | null>(null);

  useEffect(() => {
    if (!plot) return;
    const observer = new ResizeObserver(() => {
      // In a closed tab nothing has a size. The last one stays, so the chart is right in the moment the tab opens
      if (plot.offsetWidth) setWidth(plot.offsetWidth);
    });
    observer.observe(plot);
    return () => observer.disconnect();
  }, [plot]);

  const data = useMemo(() => readBars(props, look.series ?? 1), [props, look.series]);
  const { bars, rest } = data;
  const chosen = picked !== null && picked < bars.length ? picked : null;
  return {
    ...data,
    props,
    id,
    setPlot,
    width,
    height: props.height ?? look.height ?? 0,
    /** The bar somebody points at, or null. */
    picked: chosen,
    pick,
    /** The bar that is lit. */
    at: chosen ?? rest,
  };
}

export type BarChart = ReturnType<typeof useBarChart>;

type Piece = { chart: BarChart };

/** The class names of the shape of one bar. */
export const shapeOf = ({ at }: BarChart, i: number) => `bar-shape${i === at ? ' is-lit' : ''}`;

/** The same for bars that lie around or on each other: `--fresh` is how much of your colour a bar has, and the older ones have less. */
export const layerOf = ({ at, bars }: BarChart, i: number) => ({
  className: i === at ? 'bar-layer is-lit' : 'bar-layer',
  style: { '--fresh': `${[100, 100, 82, 62, 42, 22][bars.length - 1 - i] ?? 0}%` } as CSSProperties,
});

export function Card({ chart, className, children }: Piece & { className: string; children: ReactNode }) {
  return (
    <section className={`bar-chart ${className}`} aria-labelledby={chart.id}>
      <div className="bar-card">{children}</div>
    </section>
  );
}

/** Words that change while you point. The longest ones lie invisible underneath and hold the room. */
export function Steady({ className, texts, children }: { className: string; texts: string[]; children: string }) {
  const longest = texts.reduce((a, b) => (widthOf(b, 1) > widthOf(a, 1) ? b : a), '');
  return (
    <p className={`bar-steady ${className}`} data-longest={longest} style={{ '--length': longest.length || 1 } as CSSProperties}>
      <span>{children}</span>
    </p>
  );
}

/** The amount in large type and what it belongs to: the bar somebody points at, or `rest`. */
export function Figure({ chart, rest = chart.total }: Piece & { rest?: Reading }) {
  const { bars, picked, total } = chart;
  const reading = (picked === null ? undefined : bars[picked]) ?? rest;
  const all = [total, ...bars];
  return (
    <>
      <Steady className="bar-figure" texts={all.map(({ amount }) => amount)}>
        {reading.amount}
      </Steady>
      <Steady className="bar-when" texts={all.map(({ when }) => when)}>
        {reading.when}
      </Steady>
    </>
  );
}

export function Head({ chart, note, children }: Piece & { note?: string; children?: ReactNode }) {
  return (
    <header className="bar-head">
      <h3 id={chart.id} className="bar-title">
        {chart.props.title}
      </h3>
      {note && <p className="bar-note">{note}</p>}
      {children}
    </header>
  );
}

export function Empty({ chart, height = chart.height }: Piece & { height?: number | string }) {
  return (
    <p className="bar-empty" style={{ height }}>
      {chart.say('empty')}
    </p>
  );
}

/** What every bar has in common as a button: pointing at it or walking to it with the keys reads it, and all bars together take one press of Tab. */
export function buttonOf({ bars, at, pick }: BarChart, i: number, newestOnTop = false) {
  const down = newestOnTop ? -1 : 1;
  return {
    type: 'button' as const,
    className: i === at ? 'bar-button is-lit' : 'bar-button',
    'aria-label': bars[i]!.spoken,
    tabIndex: i === at ? 0 : -1,
    onPointerEnter: () => pick(i),
    onFocus: () => pick(i),
    onBlur: () => pick(null),
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      const to = { ArrowRight: i + 1, ArrowLeft: i - 1, ArrowDown: i + down, ArrowUp: i - down, Home: 0, End: bars.length - 1 }[event.key];
      if (to === undefined) return;
      event.preventDefault();
      const buttons = event.currentTarget.parentElement!.querySelectorAll('button');
      buttons[Math.max(0, Math.min(bars.length - 1, to))]!.focus();
    },
  };
}

/** The group that holds the buttons. When the pointer leaves, the bar that has the focus is read again. */
export function groupOf({ setPlot, pick, props, total }: BarChart) {
  return {
    ref: setPlot,
    role: 'group',
    dir: 'ltr',
    'aria-label': `${props.title}, ${total.when}`,
    onPointerLeave: ({ currentTarget }: { currentTarget: HTMLElement }) => {
      const focused = [...currentTarget.querySelectorAll('button')].findIndex((button) => button === document.activeElement);
      pick(focused < 0 ? null : focused);
    },
  };
}

/** Where a bar answers to the pointer, and where its words stand. */
export type Place = {
  left: number;
  top: number;
  width: number;
  height: number;
  /** A path that cuts this area to a shape. */
  clip?: string;
  /** The middle of the name, or where it begins if `align` is 'start'. */
  x: number;
  /** The middle of its height. It may depend on where the name begins and ends. */
  y: number | ((from: number, to: number) => number);
  align?: 'middle' | 'start';
  /** The name stands on the bar, not beside it. */
  onBar?: boolean;
  /** The right end of the amount, for a design that writes it beside the name. */
  amountX?: number;
  /** Is there room for the words? Left out: they show where they do not touch the next ones. */
  hasRoom?: boolean;
};

type PlotProps = Piece & {
  places: Place[];
  /** The SVG shapes. */
  children: ReactNode;
  height?: number;
  nameSize?: number;
  /** How far a name may pass the side of the drawing. */
  overhang?: number;
  newestOnTop?: boolean;
};

/** The drawing, and over it one button for each bar with its name. */
export function Plot({ chart, places, children, height = chart.height, nameSize = 15, overhang = 0, newestOnTop }: PlotProps) {
  const { bars, rest, at, width, hasDates } = chart;
  if (!bars.length) return <Empty chart={chart} />;

  const names = bars.map(({ name }) => name);
  const row = nameRow({ names, centers: places.map(({ x }) => x), size: nameSize, width, overhang, hasDates, rest, chosen: at });

  return (
    <div className="bar-plot" style={{ height, '--name': `${nameSize}px` } as CSSProperties} {...groupOf(chart)}>
      <svg className="bar-drawing" style={{ '--lift': `url(#${chart.id}lift)` } as CSSProperties} aria-hidden="true">
        {/* An SVG filter, because Safari leaves out what CSS does to a part of a drawing */}
        <filter id={`${chart.id}lift`} x="-20%" y="-20%" width="140%" height="140%" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
          <feDropShadow className="bar-lift" dx="0" dy="1" stdDeviation="5" />
        </filter>
        {children}
      </svg>
      {places.map(({ left, top, width: wide, height, clip, x, y, align = 'middle', onBar, amountX, hasRoom }, i) => {
        const [middle, half] = [row.middles[i]!, row.half[i]!];
        const words = `bar-name is-${align}${onBar ? ' is-on-bar' : ''}`;
        const isShown = hasRoom ?? row.shown[i];
        const nameY = (typeof y === 'number' ? y : y(middle - half, middle + half)) - top;
        const most = amountX === undefined ? row.room : amountX - x - widthOf(bars[i]!.amount, nameSize) - 7;
        return (
          <button key={i} {...buttonOf(chart, i, newestOnTop)} style={{ left, top, width: wide, height, clipPath: clip && `path('${clip}')` }}>
            {isShown && (
              <span className={words} style={{ left: (align === 'middle' ? middle : x) - left, top: nameY }}>
                <span style={{ maxWidth: most }}>{bars[i]!.name}</span>
              </span>
            )}
            {isShown && amountX !== undefined && (
              <span className={`${words} is-amount`} style={{ left: amountX - left, top: nameY }}>
                {bars[i]!.amount}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Room under the floor for one row of names. */
export const underFloor = 28;

/** Bars side by side: the whole column can be pointed at, as far as the drawing goes, and the names stand in a row under the floor. */
export function columnPlaces({ bars, width, height }: BarChart, pitch: number, middle = (i: number) => (i + 0.5) * pitch): Place[] {
  return bars.map((_, i) => {
    const [left, right] = [Math.max(0, middle(i) - pitch / 2), Math.min(width, middle(i) + pitch / 2)];
    return { left, top: 0, width: right - left, height, x: middle(i), y: height - underFloor + 17 };
  });
}

const rowGap = 42;

/**
 * The names of the series with their amounts. They stand in one row if the longest amount of any bar fits,
 * otherwise in rows of three or two, so pointing never moves them. `extra` is the height the rows after the first one take.
 */
export function keyOf({ parts, bars, total, width }: BarChart) {
  const wide = parts.map((name, i) => Math.ceil(Math.max(widthOf(name, 13) + 14, widest([total, ...bars].map((one) => one.parts[i]!), 13))));
  const columnsOf = (count: number) => Array.from({ length: count }, (_, column) => Math.max(0, ...wide.filter((_, i) => i % count === column)));
  const count = [5, 3, 2].map((most) => Math.min(most, parts.length)).find((count) => columnsOf(count).reduce((sum, one) => sum + one + 8, -8) <= width) ?? 1;
  return { count, extra: (Math.ceil(parts.length / count) - 1) * rowGap };
}

/** Which colour is which series, and its amount. One series needs no key. */
export function Key({ chart, count }: Piece & { count?: number }) {
  const { parts, bars, total, picked } = chart;
  if (parts.length < 2 || !bars.length) return null;
  const reading = (picked === null ? undefined : bars[picked]) ?? total;
  const length = Math.max(...[total, ...bars].flatMap((one) => one.parts.map((part) => part.length)));
  const style = { '--length': length, gridTemplateColumns: count && `repeat(${count}, minmax(0, max-content))` };
  return (
    <ul className="bar-key" role="list" style={style as CSSProperties}>
      {parts.map((name, i) => (
        <li key={i} className={`bar-part is-${i + 1}`}>
          <span>{name}</span> <b style={{ minWidth: widest([total, ...bars].map((one) => one.parts[i]!), 13) }}>{reading.parts[i]}</b>
        </li>
      ))}
    </ul>
  );
}
