'use client';

import { memo, useEffect, useId, useMemo, useState } from 'react';
import type { CSSProperties, PointerEvent, ReactNode } from 'react';
import { createNumbers, makeScale, readSum, widthOf } from './data';
import type { AreaOneProps } from './data';
import { areaPath, curveThrough } from './drawing';
import './shared.css';

export type { AreaOneLabels, AreaOneProps, AreaPoint, AreaSeries } from './data';

/** Until the size is known, and on the server, the smallest one: what fits there fits everywhere. */
const smallest = 300;

/** Everything the pieces below need: the numbers, the shapes, the words and the step that is being read. */
export function useAreaOne(props: AreaOneProps) {
  const id = useId();
  const [plot, setPlot] = useState<HTMLElement | null>(null);
  const [width, setWidth] = useState(smallest);
  const [picked, pick] = useState<number | null>(null);

  useEffect(() => {
    if (!plot) return;
    const observer = new ResizeObserver(() => {
      // In a closed tab nothing has a size. The last one stays
      if (plot.offsetWidth) setWidth(plot.offsetWidth);
    });
    observer.observe(plot);
    return () => observer.disconnect();
  }, [plot]);

  const data = useMemo(() => prepare(props), [props]);
  const { steps, moments } = data;
  const at = Math.min(picked ?? steps.length - 1, steps.length - 1);
  const isRest = at === steps.length - 1;
  /** Both sides of the step, and the height of the sum at its end, in percent. */
  const place = { from: (moments[at]?.x ?? 0) * 100, to: (moments[at + 1]?.x ?? 0) * 100, y: data.scale.y(steps[at]?.sum ?? 0) };
  return { ...data, data, props, id, width, setPlot, at, pick, isRest, step: steps[at], place };
}

export type AreaOneChart = ReturnType<typeof useAreaOne>;
type Piece = { chart: AreaOneChart };

function prepare(props: AreaOneProps) {
  const { moments, steps, labels } = readSum(props);
  const numbers = createNumbers(props);
  const scale = makeScale(moments);
  const curve = curveThrough(moments.map(({ x, sum }) => ({ x: x * 100, y: scale.y(sum) })));
  const longest = (texts: string[]) => texts.reduce((a, b) => (b.length > a.length ? b : a), '');
  return {
    moments,
    steps,
    labels,
    numbers,
    scale,
    ground: scale.y(0),
    curve,
    /** The words above the drawing keep the room of the longest ones, so nothing jumps while you point. */
    longest: {
      sum: longest(steps.map(({ sum }) => numbers.amount(sum))),
      amount: longest(steps.map(({ amount }) => numbers.signed(amount))),
      stretch: longest(steps.map(({ stretch }) => stretch)),
      hint: longest([props.hint ?? '', ...steps.map(({ until }) => until)]),
    },
  };
}

// ---------------------------------------------------------------- pieces

export function Card({ chart, className, children }: Piece & { className: string; children: ReactNode }) {
  return (
    <section className={`area-one area-one-daily ${className}`} aria-labelledby={chart.id}>
      <div className="area-one-card">
        {children}
        <Table props={chart.props} data={chart.data} />
      </div>
    </section>
  );
}

/** Words that change while you point. The longest ones lie invisible underneath and hold the room. */
function Steady({ longest, children }: { longest: string; children: ReactNode }) {
  return (
    <span className="area-one-steady" data-longest={longest}>
      <span>{children}</span>
    </span>
  );
}

/** The title, the sum up to the step you are on, and the hint. */
export function Sum({ chart }: Piece) {
  const { props, step, steps, isRest, numbers, labels, longest } = chart;
  const isEmpty = steps.every(({ sum }) => !sum);
  return (
    <div className="area-one-sum" style={{ '--length': longest.sum.length || 1 } as CSSProperties}>
      <h3 id={chart.id}>{props.title}</h3>
      <p className="area-one-figure">
        <Steady longest={longest.sum}>{numbers.amount(step?.sum ?? 0)}</Steady>
      </p>
      <p className="area-one-hint">
        {isRest && !isEmpty && props.trend && <Arrow trend={props.trend} />}
        <Steady longest={longest.hint}>{!isRest ? step?.until : isEmpty ? labels.empty : props.hint}</Steady>
      </p>
    </div>
  );
}

/** What the step you are on brought. */
export function Part({ chart: { step, numbers, longest } }: Piece) {
  if (!step) return null;
  return (
    <div className="area-one-part" style={{ '--length': longest.amount.length } as CSSProperties}>
      <Steady longest={longest.stretch}>{step.stretch}</Steady>
      <b>
        <Steady longest={longest.amount}>{numbers.signed(step.amount)}</Steady>
      </b>
    </div>
  );
}

function Arrow({ trend }: { trend: 'up' | 'down' }) {
  return (
    <i className="area-one-arrow">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={trend === 'up' ? 'M6 18L18 6M9 6h9v9' : 'M6 6l12 12M18 9v9H9'} />
      </svg>
    </i>
  );
}

/** The drawing with its scale. Pointing anywhere in it reads a step, and so do the arrow keys of the slider inside. */
export function Plot({ chart, children }: Piece & { children: ReactNode }) {
  const { props, moments, steps, step, at, pick, place, width, numbers, scale } = chart;
  if (!step) return <div className="area-one-plot" style={{ height: props.height }} />;

  const point = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width;
    const next = moments.findIndex((moment, i) => i > 0 && moment.x > x);
    pick(next < 0 ? steps.length - 1 : next - 1);
  };
  const slider = (event: { currentTarget: HTMLElement }) => event.currentTarget.querySelector('input');

  return (
    <div
      ref={chart.setPlot}
      className="area-one-plot"
      dir="ltr"
      style={{ '--from': `${place.from}%`, '--to': `${place.to}%`, '--y': `${place.y}%`, height: props.height } as CSSProperties}
      // Near the left side the numbers of the scale step aside for the mark, if there is room beside it
      data-near={((place.from / 100) * width < 76 && (place.to / 100) * width < width - 90) || undefined}
      onPointerDown={point}
      onPointerMove={point}
      onPointerLeave={(event) => slider(event) !== document.activeElement && pick(null)}
      onMouseDown={(event) => {
        event.preventDefault();
        slider(event)?.focus({ preventScroll: true });
      }}
    >
      <div aria-hidden="true">
        {scale.marks.map((mark) => (
          <div key={mark} className="area-one-rule" style={{ top: `${scale.y(mark)}%` }}>
            <span>{numbers.compact(mark)}</span>
          </div>
        ))}
        <div className="area-one-rule" style={{ top: `${scale.y(0)}%` }} />
      </div>
      {children}
      <Names chart={chart} />
      <input
        type="range"
        className="area-one-slider"
        min={0}
        max={steps.length - 1}
        value={at}
        aria-label={props.title}
        aria-valuetext={`${step.until}, ${numbers.amount(step.sum)}, ${step.stretch} ${numbers.signed(step.amount)}`}
        onChange={(event) => pick(Number(event.target.value))}
        onBlur={() => pick(null)}
      />
    </div>
  );
}

/** The area up to the end of the step you are on, or only that step. Without either the whole of it. */
export function Area({ chart: { curve, ground, at }, only, className }: Piece & { only?: 'upTo' | 'step'; className: string }) {
  const part = only === 'upTo' ? curve.slice(0, at + 1) : only === 'step' ? curve.slice(at, at + 1) : curve;
  return <path className={className} d={areaPath(part, ground)} />;
}

/** An SVG that is stretched over the drawing. Its unit is one percent of the width and of the height. */
export function Drawing({ children }: { children: ReactNode }) {
  return (
    <svg className="area-one-drawing" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {children}
    </svg>
  );
}

/** The names under the steps. The one you are on always shows, and those it would touch step aside. */
function Names({ chart: { steps, moments, at, width } }: Piece) {
  const middle = (i: number) => (((moments[i]?.x ?? 0) + (moments[i + 1]?.x ?? 0)) / 2) * width;
  // The first and the last one stay inside the drawing
  const half = (i: number) => widthOf(steps[i]!.name) / 2 + 9;
  const left = (i: number) => Math.max(half(i), Math.min(width - half(i), middle(i)));
  // The mark of the time you are on can be wider than its name
  const reach = (i: number) => (i === at ? Math.max(half(i), (((moments[i + 1]?.x ?? 0) - (moments[i]?.x ?? 0)) * width) / 2 + 15) : half(i));
  const touches = (i: number, k: number) => Math.abs(left(i) - left(k)) < reach(i) + reach(k) - 10;
  const free: number[] = [];
  for (let i = steps.length - 1; i >= 0; i--) if (i !== at && !touches(i, at) && (!free.length || !touches(i, free.at(-1)!))) free.push(i);
  return (
    <div className="area-one-names" aria-hidden="true">
      {[...free, at].map((i) => (
        <span key={i} className={i === at ? 'is-chosen' : undefined} style={{ left: `${(left(i) / width) * 100}%` }}>
          {steps[i]!.name}
        </span>
      ))}
    </div>
  );
}

/** All numbers as a table, for screen readers only. It is not drawn again while you point. */
const Table = memo(function Table({ props, data: { steps, labels, numbers } }: Pick<AreaOneChart, 'props' | 'data'>) {
  if (!steps.length) return null;
  return (
    <div className="area-one-table">
      <table>
        <caption>{props.title}</caption>
        <thead>
          <tr>
            <th scope="col">{labels.time}</th>
            <th scope="col">{props.series.name}</th>
            <th scope="col">{labels.amount}</th>
          </tr>
        </thead>
        <tbody>
          {steps.map(({ stretch, sum, amount }, i) => (
            <tr key={i}>
              <th scope="row">{stretch}</th>
              <td>{numbers.amount(sum)}</td>
              <td>{numbers.amount(amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
});
