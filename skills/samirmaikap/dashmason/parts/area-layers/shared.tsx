'use client';

import { memo, useEffect, useId, useMemo, useState } from 'react';
import type { CSSProperties, KeyboardEvent, PointerEvent, ReactNode } from 'react';
import { drawBands } from './bands';
import { createNumbers, longestOf, readLayers, widthOf } from './data';
import type { AreaLayersProps } from './data';
import './shared.css';

export type { AreaLayersLabels, AreaLayersPoint, AreaLayersProps, AreaLayersSeries } from './data';

/** Until the size is known, and on the server, the smallest one: what fits there fits everywhere. */
const smallest = 300;

/** Everything the pieces below need: the numbers, the shapes, the time that is being read and the layer that is pressed. */
export function useAreaLayers(props: AreaLayersProps) {
  const id = useId();
  const [plot, setPlot] = useState<HTMLElement | null>(null);
  const [width, setWidth] = useState(smallest);
  const [read, pick] = useState<number | null>(null);
  const [chosen, choose] = useState<number | null>(null);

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
  const { times, layers } = data;
  const at = Math.min(read ?? times.length - 1, times.length - 1);
  /** -1: none. */
  const picked = chosen !== null && chosen < layers.length ? chosen : -1;
  const press = (i: number) => choose(picked === i ? null : i);
  const free = () => choose(null);
  return { ...data, data, props, id, width, setPlot, at, time: times[at], pick, picked, press, free };
}

export type AreaLayersChart = ReturnType<typeof useAreaLayers>;
type Piece = { chart: AreaLayersChart };

function prepare(props: AreaLayersProps) {
  const data = readLayers(props);
  const { layers, times, total, hint, hintOf } = data;
  const numbers = createNumbers(props);
  return {
    ...data,
    numbers,
    drawing: drawBands(layers.map(({ amounts }) => amounts)),
    /** Words that change keep the room of the longest ones, so nothing jumps. */
    longest: {
      total: longestOf([total, ...layers.map(({ total }) => total)].map(numbers.amount)),
      hint: longestOf([hint, ...layers.map(hintOf)]),
      time: longestOf(times.map(({ full }) => full)),
      sum: longestOf(times.map(({ sum }) => numbers.amount(sum))),
      amount: longestOf(layers.flatMap(({ amounts }) => amounts.map(numbers.amount))),
    },
  };
}

const lengthOf = (text: string) => ({ '--length': text.length || 1 }) as CSSProperties;

/** Five colours, one after the other. */
const toneOf = (i: number) => (i % 5) + 1;

// ---------------------------------------------------------------- pieces

export function Card({ chart, className, children }: Piece & { className: string; children: ReactNode }) {
  return (
    <section
      className={`area-layers area-layers-daily ${className}`}
      aria-labelledby={chart.id}
      data-long={chart.longest.amount.length > 11 || undefined}
      onKeyDown={(event) => event.key === 'Escape' && chart.free()}
    >
      <div className="area-layers-card">
        {children}
        <Table props={chart.props} data={chart.data} />
      </div>
    </section>
  );
}

/** Words that change. The longest ones lie invisible underneath and hold the room. */
function Steady({ longest, children }: { longest: string; children: ReactNode }) {
  return (
    <span className="area-layers-steady" data-longest={longest}>
      <span>{children}</span>
    </span>
  );
}

/** The title and the total of everything, or of the pressed layer. Beside it the time you are on. */
export function Sums({ chart }: Piece) {
  const { props, id, layers, picked, total, hint, hintOf, time, numbers, longest } = chart;
  const layer = layers[picked];
  return (
    <header className="area-layers-sums">
      <div className="area-layers-sum" style={lengthOf(longest.total)} aria-live="polite">
        <h3 id={id}>{props.title}</h3>
        <p className="area-layers-figure">
          <Steady longest={longest.total}>{numbers.amount(layer ? layer.total : total)}</Steady>
        </p>
        <p className="area-layers-hint">
          <Steady longest={longest.hint}>{layer ? hintOf(layer) : hint}</Steady>
        </p>
      </div>
      {time && (
        <div className="area-layers-part" style={lengthOf(longest.sum)}>
          <Steady longest={longest.time}>{time.full}</Steady>
          <b>
            <Steady longest={longest.sum}>{numbers.amount(time.sum)}</Steady>
          </b>
        </div>
      )}
    </header>
  );
}

/** The drawing and the list of its layers. `children` lie behind the areas, `front` lies over them. */
export function Plot({ chart, children, front, hasStrip }: Piece & { children?: ReactNode; front?: ReactNode; hasStrip?: boolean }) {
  const { props, data, id, width, times, time, at, pick, picked, numbers, layers, drawing } = chart;
  const { top, bottom, zero, tops } = drawing;
  if (!time) return <div className="area-layers-box" style={{ minHeight: props.height }} />;

  const point = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    pick(Math.max(0, Math.min(times.length - 1, Math.floor(((event.clientX - box.left) / box.width) * times.length))));
  };
  const slider = (event: { currentTarget: HTMLElement }) => event.currentTarget.querySelector('input');
  const place = { '--from': `${(at / times.length) * 100}%`, '--to': `${((at + 1) / times.length) * 100}%`, '--y': `${tops[at]}%` };
  const spoken = layers.map(({ name, amounts }) => `${name} ${amounts[at] === null ? chart.labels.noData : numbers.amount(amounts[at]!)}`);

  return (
    <div className="area-layers-box" data-below={bottom !== undefined || undefined}>
      <div
        ref={chart.setPlot}
        className="area-layers-plot"
        dir="ltr"
        style={{ ...place, minHeight: props.height } as CSSProperties}
        // Near the left side the strip of Sheet lies on the scale. The numbers step aside for it, or stand on it if there is no room beside it
        data-near={!hasStrip || (at / times.length) * width > 74 ? undefined : ((at + 1) / times.length) * width < width - 90 ? 'beside' : 'over'}
        onPointerDown={point}
        onPointerMove={point}
        onPointerLeave={(event) => slider(event) !== document.activeElement && pick(null)}
        onMouseDown={(event) => {
          event.preventDefault();
          slider(event)?.focus({ preventScroll: true });
        }}
      >
        <div aria-hidden="true">
          {top !== undefined && (
            <div className="area-layers-rule">
              <span>{numbers.compact(top)}</span>
            </div>
          )}
          {bottom !== undefined && (
            <div className="area-layers-rule is-low">
              <span>{numbers.compact(bottom)}</span>
            </div>
          )}
        </div>
        {children}
        <svg className="area-layers-areas" viewBox={`0 0 ${times.length * 100} 100`} preserveAspectRatio="none" aria-hidden="true">
          <Bands data={data} picked={picked} />
          {hasStrip && (
            <>
              <clipPath id={`${id}step`}>
                <rect x={at * 100} y="-50" width="100" height="200" />
              </clipPath>
              <g clipPath={`url(#${id}step)`}>
                <Bands data={data} picked={picked} />
              </g>
            </>
          )}
        </svg>
        {bottom !== undefined && <div className="area-layers-rule is-zero" style={{ top: `${zero}%` }} />}
        {front}
        <Names chart={chart} spill={hasStrip ? 5 : 0} />
        <input
          type="range"
          className="area-layers-slider"
          min={0}
          max={times.length - 1}
          value={at}
          aria-label={props.title}
          aria-valuetext={`${time.full}, ${numbers.amount(time.sum)}: ${spoken.join(', ')}`}
          onChange={(event) => pick(Number(event.target.value))}
          onBlur={() => pick(null)}
        />
      </div>
    </div>
  );
}

/** The areas. They are not drawn again while you point. */
const Bands = memo(function Bands({ data: { drawing }, picked }: { data: AreaLayersChart['data']; picked: number }) {
  return drawing.bands.map((path, i) => <path key={i} data-tone={toneOf(i)} data-state={picked < 0 ? undefined : picked === i ? 'open' : 'back'} d={path} />);
});

/** The names under the steps. The one you are on always shows, and those it would touch step aside. `spill`: how far its mark may stand out of the drawing. */
function Names({ chart: { times, at, width }, spill }: Piece & { spill: number }) {
  const half = (i: number) => widthOf(times[i]!.short) / 2 + 9;
  // The first and the last one stay inside the drawing
  const left = (i: number) => {
    const edge = half(i) - (i === at ? spill : 0);
    return Math.max(edge, Math.min(width - edge, ((i + 0.5) / times.length) * width));
  };
  // The mark of the time you are on can be wider than its name
  const reach = (i: number) => (i === at ? Math.max(half(i), width / times.length / 2 + 15) : half(i));
  const touches = (i: number, k: number) => Math.abs(left(i) - left(k)) < reach(i) + reach(k) - 10;
  const free: number[] = [];
  for (let i = times.length - 1; i >= 0; i--) if (i !== at && !touches(i, at) && (!free.length || !touches(i, free.at(-1)!))) free.push(i);
  return (
    <div className="area-layers-names" aria-hidden="true">
      {[...free, at].map((i) => (
        <span key={i} className={i === at ? 'is-chosen' : undefined} style={{ left: `${(left(i) / width) * 100}%` }}>
          {times[i]!.short}
        </span>
      ))}
    </div>
  );
}

/** One button for each layer, in the order they lie in the drawing: the highest first. It says what the layer brought in the time you are on. */
export function List({ chart }: Piece) {
  const { props, layers, labels, at, picked, press, numbers, longest } = chart;
  if (!layers.length) return null;
  const walk = (event: KeyboardEvent<HTMLElement>) => {
    const buttons = [...event.currentTarget.querySelectorAll('button')];
    const from = buttons.findIndex((button) => button === event.target);
    const next = { ArrowDown: from + 1, ArrowRight: from + 1, ArrowUp: from - 1, ArrowLeft: from - 1, Home: 0, End: buttons.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    buttons[Math.max(0, Math.min(buttons.length - 1, next))]?.focus();
  };
  return (
    <ul className="area-layers-list" role="list" data-count={layers.length} aria-label={labels.layers.replace('{title}', () => props.title)} style={lengthOf(longest.amount)} onKeyDown={walk}>
      {layers
        .map(({ name, icon, amounts }, i) => (
          <li key={i} data-tone={toneOf(i)}>
            <button type="button" aria-pressed={picked === i} onClick={() => press(i)}>
              <span className="area-layers-name">
                <i className="area-layers-icon">{icon}</i>
                <span title={name}>{name}</span>
              </span>
              <b>{numbers.amount(amounts[at] ?? null)}</b>
            </button>
          </li>
        ))
        .reverse()}
    </ul>
  );
}

/** All numbers as a table, for screen readers only. It is not drawn again while you point. */
const Table = memo(function Table({ props, data: { times, layers, labels, numbers } }: Pick<AreaLayersChart, 'props' | 'data'>) {
  if (!times.length) return null;
  return (
    <div className="area-layers-table">
      <table>
        <caption>{props.title}</caption>
        <thead>
          <tr>
            <th scope="col">{labels.time}</th>
            {layers.map(({ name }, i) => (
              <th key={i} scope="col">
                {name}
              </th>
            ))}
            <th scope="col">{labels.total}</th>
          </tr>
        </thead>
        <tbody>
          {times.map(({ full, sum }, at) => (
            <tr key={at}>
              <th scope="row">{full}</th>
              {layers.map(({ amounts }, i) => (
                <td key={i}>{amounts[at] === null ? labels.noData : numbers.amount(amounts[at]!)}</td>
              ))}
              <td>{numbers.amount(sum)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
});
