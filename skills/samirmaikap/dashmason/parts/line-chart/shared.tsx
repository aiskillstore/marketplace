'use client';

import { memo, useEffect, useId, useMemo, useState } from 'react';
import type { CSSProperties, MouseEvent, PointerEvent, ReactNode } from 'react';
import { createClock, createNumbers, defaultLabels, makeScale, readAloud, readRows } from './data';
import type { LineChartProps, Reading, Row, Scale } from './data';
import { drawCurve, endTicks, hiddenStretches, middleOf, pickTicks, placeNames, widthOf } from './drawing';
import type { Curve, Line, Name, Named, NameSettings, Size, Stretch, Surroundings, Tick } from './drawing';
import './shared.css';

export type { LineChartProps, LineLabels, LinePart, LinePoint, LineSeries } from './data';

export type Look = NameSettings & {
  /** The scale ends at a round number and is written at the side. Without it the highest value fills the drawing. */
  scale: boolean;
  /** The mark of the chosen time is a strip, at least as wide as the time that is written in it. */
  strip?: boolean;
  /** What a row stands for, if not for one moment. */
  rows?: (rows: Row[]) => Row[];
  /** How a line is drawn, if not as a round line over zero. */
  curve?: (rows: Row[], line: Line, scale: Scale) => Curve;
  /** The main shape lies over the other one everywhere, not only where it is the lower one. */
  mainOnTop?: boolean;
  /** Where the names go, if the usual search is not enough. */
  names?: (lines: Named[], around: Surroundings, data: LineData) => Name[];
};

/** Until the size is known, and on the server, the smallest one a chart is made for: what fits there fits everywhere. */
const smallest: Size = { width: 290, height: 170 };

/** Everything the pieces below need: the numbers, the shapes, the words and the time that is being read. */
export function useLineChart(props: LineChartProps, look: Look) {
  const id = useId();
  const [plot, setPlot] = useState<HTMLElement | null>(null);
  const [size, setSize] = useState(smallest);
  const [picked, pick] = useState<number | null>(null);

  useEffect(() => {
    if (!plot) return;
    const observer = new ResizeObserver(() => {
      // In a closed tab nothing has a size. The last one stays, so the chart is right in the moment the tab opens
      if (plot.offsetWidth) setSize({ width: plot.offsetWidth, height: plot.offsetHeight });
    });
    observer.observe(plot);
    return () => observer.disconnect();
  }, [plot]);

  const data = useMemo(() => prepare(props, look), [props, look]);
  const { rows, lines, rest } = data;
  const at = Math.min(picked ?? rest, rows.length - 1);

  const ticks = useMemo(() => {
    if (rows[0]?.since !== undefined) return endTicks(rows, data.readings.map(({ tick }) => tick), size.width);
    return pickTicks(rows, data.clock, size.width, look);
  }, [rows, data, size.width, look]);
  const names = useMemo(() => {
    const { ground, main, other } = data;
    const row = rows[rest];
    const mark = row && { x: row.x, y: typeof row.main === 'number' ? main.y(row.main) : other.y(row.other ?? 0) };
    const grid = data.grid.rules.map(({ y }) => y);
    const guide = look.strip ? stripOf(data.readings[rest]) + 2 : look.guide;
    const front = look.mainOnTop ? [{ from: 0, to: 100 }] : data.front;
    return (look.names ?? placeNames)(lines, { ground, grid, front, mark, size, settings: { ...look, guide } }, data);
  }, [data, rows, lines, rest, size, look]);

  return { ...data, look, id, size, setPlot, ticks, names, at, pick, row: rows[at], reading: data.readings[at] ?? data.blank };
}

export type LineData = ReturnType<typeof prepare>;
export type LineChart = ReturnType<typeof useLineChart>;

/** Half the width of the strip in Sheet, as in sheet.css. */
const stripOf = (reading: Reading | undefined) => Math.max(28, widthOf(reading?.when ?? '') / 2 + 7);

function prepare(props: LineChartProps, look: Look) {
  const { series, compareWith, locale = 'en-US' } = props;
  const labels = { ...defaultLabels, ...props.labels };
  const { scale: roundScale, curve = drawCurve } = look;
  const moments = readRows(props);
  const rows = look.rows ? look.rows(moments) : moments;
  const scale = makeScale(rows, roundScale);
  const clock = createClock(rows, locale);
  const numbers = createNumbers(props);
  const main = curve(rows, 'main', scale);
  const other = curve(rows, 'other', scale);
  const { ground } = main;
  const hidden = compareWith ? hiddenStretches(main, other, ground) : [];

  const lastOf = (line: Line) => rows.reduce((last, row, i) => (typeof row[line] === 'number' ? i : last), -1);
  const end = lastOf('main');
  const lines = [
    { line: 'main' as const, text: series.name, curve: main },
    ...(compareWith ? [{ line: 'other' as const, text: compareWith.name, curve: other }] : []),
  ].flatMap((one): Named[] => {
    const last = rows[lastOf(one.line)];
    // One or two numbers are no shape yet, so there is nothing to name
    const enough = rows.filter((row) => typeof row[one.line] === 'number').length > 2;
    return last && enough ? [{ ...one, end: { x: last.x, y: one.curve.y(last[one.line] ?? 0) } }] : [];
  });

  const readings = readAloud(props, rows, end, clock);
  const blank: Reading = { when: '', tick: '', otherWhen: '', main: labels.noData, other: labels.noData, gap: '', ahead: undefined, spoken: '' };
  const longest = (texts: string[]) => texts.reduce((a, b) => (widthOf(b) > widthOf(a) ? b : a), '');

  return {
    props,
    rows,
    scale,
    ground,
    clock,
    labels,
    main,
    other,
    lines,
    readings,
    blank,
    end,
    /** The time that is read when nobody points at another one. */
    rest: end >= 0 ? end : rows.length - 1,
    hidden,
    /** Lines that cross again and again would turn into stripes. Then no stretch comes to the front, only the edge of the main line. */
    front: hidden.length > 1 ? [] : hidden,
    symbol: numbers.symbol,
    grid: roundScale ? gridOf(scale, [main, other], numbers.compact) : { inside: true, rules: [] },
    /** The words above the drawing keep the room of the longest ones, so nothing jumps while you point. */
    longest: {
      main: longest(readings.map((one) => one.main)),
      other: longest(readings.map((one) => one.other)),
      gap: longest(readings.map((one) => one.gap)),
      when: longest(readings.map((one) => one.when)),
      otherWhen: longest(readings.map((one) => one.otherWhen)),
    },
  };
}

/** The lines of the scale. Their numbers stand in the drawing if its upper left corner is free, else in a column beside it. */
function gridOf({ top, bottom, y, isFlat }: Scale, curves: Curve[], write: (value: number) => string) {
  const corner = Array.from({ length: 21 }, (_, i) => i * 2);
  const inside = bottom === 0 && !isFlat && corner.every((x) => curves.every((curve) => (curve.at(x) ?? 100) > 63));
  const values = bottom === 0 ? [top, top / 2, 0] : top === 0 ? [0, bottom / 2, bottom] : [top, 0, bottom];
  const rules = (isFlat ? [0] : values)
    // A number too close to zero would touch the zero
    .filter((value) => value === 0 || Math.abs(y(value) - y(0)) > 14)
    .map((value) => ({ y: y(value), text: write(value), isZero: value === 0 }));
  return { inside, rules };
}

// ---------------------------------------------------------------- pieces

type Piece = { chart: LineChart };

/** A place in the drawing as CSS: --x and --y in percent. */
const place = ({ x, y }: { x?: number; y?: number }) =>
  ({ ...(x !== undefined && { '--x': `${x}%` }), ...(y !== undefined && { '--y': `${y}%` }) }) as CSSProperties;

export function Card({ chart, className, children }: Piece & { className: string; children: ReactNode }) {
  return (
    <section className={`line-chart ${className}`} aria-labelledby={chart.id}>
      <div className="line-card">
        {children}
        <Table chart={chart} />
      </div>
    </section>
  );
}

/** Words that change while you point. The longest ones lie invisible underneath and hold the room. */
function Steady({ className, longest, children }: { className: string; longest: string; children: ReactNode }) {
  return (
    <span className={`line-steady ${className}`} data-longest={longest}>
      <span>{children}</span>
    </span>
  );
}

export function Title({ chart }: Piece) {
  return (
    <h3 id={chart.id} className="line-title">
      {chart.props.title}
    </h3>
  );
}

/** How far the main line is ahead of the other one. */
export function Gap({ chart, arrow = false }: Piece & { arrow?: boolean }) {
  const { reading, longest } = chart;
  if (!longest.gap) return null;
  return (
    <p className={arrow ? 'line-gap has-arrow' : 'line-gap'}>
      <Steady className="line-gap-words" longest={longest.gap}>
        {arrow && reading.ahead !== undefined && <Icon name={reading.ahead ? 'rise' : 'fall'} />}
        {reading.gap}
      </Steady>
    </p>
  );
}

/** The value of one line at the chosen time, under or beside its name. `data-unnamed`: the drawing had no room for that name. */
export function Figure({ chart, line, children }: Piece & { line: Line; children?: ReactNode }) {
  const { props, reading, longest, names } = chart;
  const series = line === 'main' ? props.series : props.compareWith;
  if (!series) return null;
  const [when, longestWhen] = line === 'main' ? [reading.when, longest.when] : [reading.otherWhen, longest.otherWhen];
  const label = (time: string) => (time ? `${series.name}, ${time}` : series.name);
  const unnamed = props.compareWith && !names.some((name) => name.line === line);
  const length = longest[line].length || 1;
  return (
    <div
      className={`line-figure is-${line}`}
      data-unnamed={unnamed || undefined}
      style={{ '--length': length, '--longest': Math.max(length, longest.main.length, longest.other.length) } as CSSProperties}
    >
      {children}
      <Steady className="line-label" longest={label(longestWhen)}>
        {label(when)}
      </Steady>
      <Steady className="line-value" longest={longest[line]}>
        {reading[line]}
      </Steady>
    </div>
  );
}

/** The frame of the drawing. Pointing anywhere in it reads the nearest time, and so do the arrow keys of the slider inside. */
export function Plot({ chart, children }: Piece & { children: ReactNode }) {
  const { props, rows, row, reading, at, pick, size, labels } = chart;
  if (!row)
    return (
      <p className="line-empty" style={{ height: props.height }}>
        {labels.empty}
      </p>
    );

  const point = (event: PointerEvent<HTMLElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - left) / width) * 100;
    const away = (one: Row) => Math.abs(one.x - x) - (one.half ?? 0);
    pick(rows.reduce((best, one, i) => (away(one) < away(rows[best]!) ? i : best), 0));
  };
  const slider = (event: { currentTarget: HTMLElement }) => event.currentTarget.querySelector('input');
  const press = (event: MouseEvent<HTMLElement>) => {
    event.preventDefault();
    slider(event)?.focus({ preventScroll: true });
  };
  const leave = (event: PointerEvent<HTMLElement>) => {
    if (slider(event) !== document.activeElement) pick(null);
  };

  return (
    <div
      ref={chart.setPlot}
      className="line-plot"
      dir="ltr"
      data-dense={size.width / rows.length < 6 || undefined}
      style={{ ...place(row), height: props.height, marginLeft: gutterOf(chart) }}
      onPointerDown={point}
      onPointerMove={point}
      onPointerLeave={leave}
      onMouseDown={press}
    >
      {children}
      <input
        type="range"
        className="line-slider"
        min={0}
        max={rows.length - 1}
        value={at}
        aria-label={props.title}
        aria-valuetext={reading.spoken}
        onChange={(event) => pick(Number(event.target.value))}
        onBlur={() => pick(null)}
      />
      <Times chart={chart} />
    </div>
  );
}

/** The times under the drawing. The chosen one always shows, and those it would touch step aside. */
function Times({ chart }: Piece) {
  const { ticks, row, reading, size, look } = chart;
  if (!row) return null;
  const middle = ({ x, text }: Tick) => middleOf(x, text, size.width, look);
  const style = ({ x, text }: Tick) =>
    ({ ...place({ x }), '--half': `${widthOf(text) / 2 + look.inset}px`, '--beyond': `${look.beyond ?? 0}px` }) as CSSProperties;
  const chosen: Tick = { x: row.x, text: reading.tick };
  const free = ticks.filter(
    (tick) => Math.abs(middle(tick) - middle(chosen)) >= (widthOf(tick.text) + widthOf(chosen.text)) / 2 + 16,
  );
  return (
    <div className="line-times" aria-hidden="true">
      {free.map((tick) => (
        <span key={tick.x} style={style(tick)}>
          {tick.text}
        </span>
      ))}
      <span className="is-chosen" style={style(chosen)}>
        {chosen.text}
      </span>
    </div>
  );
}

/** Room for the numbers of the scale, if they stand beside the drawing. */
const gutterOf = ({ grid }: LineChart) => (grid.inside ? undefined : Math.max(...grid.rules.map(({ text }) => widthOf(text))) + 10);

/** The lines and numbers of the scale. In the drawing the numbers step aside for the guide. */
export function Grid({ chart }: Piece) {
  const { grid, row, size } = chart;
  const near = row && (row.x / 100) * size.width < 70;
  return (
    <div className={grid.inside ? 'line-grid is-inside' : 'line-grid'} data-near={near || undefined} aria-hidden="true">
      {grid.rules.map(({ y, text, isZero }) => (
        <div key={y} className={isZero ? 'line-rule is-zero' : 'line-rule'} style={place({ y })}>
          <span>{text}</span>
        </div>
      ))}
    </div>
  );
}

/** An SVG that is stretched over the drawing. Its unit is one percent of the width and of the height, or with `size` one pixel. */
export function Drawing({ className = '', size, children }: { className?: string; size?: Size; children: ReactNode }) {
  const box = size ? `0 0 ${size.width} ${size.height}` : '0 0 100 100';
  return (
    <svg className={`line-drawing ${className}`} viewBox={box} preserveAspectRatio="none" aria-hidden="true">
      {children}
    </svg>
  );
}

/** Soft light and shade: `filter="url(#id)"`. An SVG filter, because Safari leaves out what CSS does to a part of a drawing. With `drop` it is a shadow, so far below. */
export function Soft({ id, by, drop }: { id: string; by: number; drop?: number }) {
  return (
    <filter id={id} x="-20%" y="-20%" width="140%" height="140%" filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
      {drop === undefined ? <feGaussianBlur stdDeviation={by} /> : <feDropShadow className="line-drop" dx="0" dy={drop} stdDeviation={by} />}
    </filter>
  );
}

/** Only what lies between two places of a drawing. */
export function Between({ from, to, children }: Stretch & { children: ReactNode }) {
  return (
    // An SVG inside an SVG cuts off what lies outside of it
    <svg className="line-front" x={from} width={to - from} height="100" viewBox={`${from} 0 ${to - from} 100`} preserveAspectRatio="none">
      {children}
    </svg>
  );
}

/** The main shape once more, where it would lie hidden behind the other one. */
export function Front({ chart: { front, main } }: Piece) {
  return front.map((stretch) => (
    <Between key={stretch.from} {...stretch}>
      <path className="line-area is-main" d={main.area} />
    </Between>
  ));
}

/** The names of the lines, where there is room for them. The strip of Sheet hides the one it lies on. */
export function Names({ chart }: Piece) {
  const { names, row, look, size, reading } = chart;
  const strip = row ? middleOf(row.x, reading.when, size.width, { inset: 0 }) : 0;
  return names
    .filter(({ x, text }) => !look.strip || Math.abs((x / 100) * size.width - strip) > stripOf(reading) + widthOf(text) / 2)
    .map(({ line, text, x, y, on }) => (
      <span key={line} className="line-name" data-on={on} style={place({ x, y })} aria-hidden="true">
        {text}
      </span>
    ));
}

/** The mark of the chosen time. */
export function Guide({ chart }: Piece) {
  return <i className="line-guide" style={{ '--half': `${widthOf(chart.reading.when) / 2}px` } as CSSProperties} />;
}

/** A round mark on each line at the chosen time. */
export function Dots({ chart }: Piece) {
  const { row, scale } = chart;
  return (['other', 'main'] as const).map((line) => {
    const value = row?.[line];
    return row && typeof value === 'number' && <i key={line} className={`line-dot is-${line}`} style={place({ x: row.x, y: scale.y(value) })} />;
  });
}

/** All numbers as a table, for screen readers only. */
const Table = memo(function Table({ chart }: Piece) {
  const { props, readings, labels } = chart;
  if (!readings.length) return null;
  return (
    <div className="line-table">
      <table>
        <caption>{props.title}</caption>
        <thead>
          <tr>
            <th scope="col">{labels.time}</th>
            <th scope="col">{props.series.name}</th>
            {props.compareWith && <th scope="col">{props.compareWith.name}</th>}
          </tr>
        </thead>
        <tbody>
          {readings.map(({ when, main, other }, i) => (
            <tr key={i}>
              <th scope="row">{when}</th>
              <td>{main}</td>
              {props.compareWith && <td>{other}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}, (before, after) => before.chart.readings === after.chart.readings);

const icons = {
  rise: 'M6 18 18 6M9 6h9v9',
  fall: 'm6 6 12 12M18 9v9H9',
  trend: 'm4 16 5-5 4 3 7-8M15 6h5v5',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7.5V12l3 2',
};

export function Icon({ name }: { name: keyof typeof icons }) {
  return (
    <svg className="line-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={icons[name]} />
    </svg>
  );
}

/** The round or plain sign in front of a figure: the currency, or a small line for other numbers. */
export function Sign({ chart, line }: Piece & { line: Line }) {
  const { symbol } = chart;
  return (
    <span className="line-sign" aria-hidden="true">
      {line === 'other' ? <Icon name="clock" /> : symbol && symbol.length < 3 ? symbol : <Icon name="trend" />}
    </span>
  );
}
