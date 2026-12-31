'use client';

import { memo, useEffect, useId, useMemo, useState } from 'react';
import type { CSSProperties, PointerEvent, ReactNode } from 'react';
import { createNumbers, longest, namesWithRoom, readMoments, widthOf } from './data';
import type { LineNextProps } from './data';
import { drawBand, makeScale } from './drawing';
import './shared.css';

export type { ExpectedPoint, LineNextLabels, LineNextProps, LinePoint, LineSeries } from './data';

/** Until the size is known, and on the server, the smallest one: what fits there fits everywhere. */
const smallest = 300;

/** Everything the pieces below need: the amounts, the shapes, the words and the time that is being read. */
export function useLineNext(props: LineNextProps) {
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
  const at = Math.min(picked ?? data.rest, Math.max(0, data.moments.length - 1));
  return { ...data, data, props, id, width, setPlot, at, pick, moment: data.moments[at], words: data.words[at] };
}

export type LineNextChart = ReturnType<typeof useLineNext>;
type Piece = { chart: LineNextChart };

type Row = [name: string, amount: string];

function prepare(props: LineNextProps) {
  const { moments, past, rest, labels } = readMoments(props);
  const numbers = createNumbers(props);
  const scale = makeScale(moments);
  const { amount } = numbers;
  const words = moments.map(({ amount: now, low, high, isNext, full }, i) => {
    const last = moments[i - 1];
    const rows: [Row, Row] = isNext
      ? [[labels.atMost, amount(high)], [labels.atLeast, amount(low)]]
      : [[last ? last.full : labels.before, last ? amount(last.amount) : '–'], [labels.change, last ? numbers.signed(now - last.amount) : '–']];
    return { amount: amount(now), hint: (isNext ? labels.likelyIn : labels.happenedIn).replace('{time}', full), rows };
  });
  return {
    moments,
    past,
    rest,
    labels,
    numbers,
    scale,
    words,
    shapes: moments.length ? drawBand(moments, past, scale) : undefined,
    /** The words above the drawing keep the room of the longest ones, so nothing jumps while you point. */
    longest: {
      amount: longest([amount(0), ...words.map((word) => word.amount)]),
      hint: longest([labels.empty, ...words.map(({ hint }) => hint)]),
      row: longest([`${labels.atMost} –`, ...words.flatMap(({ rows }) => rows.map((row) => row.join(' ')))]),
    },
  };
}

// ---------------------------------------------------------------- pieces

export function Card({ chart, className, children }: Piece & { className: string; children: ReactNode }) {
  return (
    <section className={`line-next line-next-daily ${className}`} aria-labelledby={chart.id}>
      <div className="line-next-card">
        <header className="line-next-head">
          <Sum chart={chart} />
          <Ends chart={chart} />
        </header>
        {children}
        <Table props={chart.props} data={chart.data} />
      </div>
    </section>
  );
}

/** Words that change while you point. The longest ones lie invisible underneath and hold the room. */
function Steady({ longest, children }: { longest: string; children: ReactNode }) {
  return (
    <span className="line-next-steady" data-longest={longest}>
      <span>{children}</span>
    </span>
  );
}

/** The title, and the amount of the time you are on. */
function Sum({ chart: { id, props, words, numbers, labels, longest } }: Piece) {
  return (
    <div className="line-next-sum" style={{ '--length': longest.amount.length } as CSSProperties}>
      <h3 id={id}>{props.title}</h3>
      <p className="line-next-figure">
        <Steady longest={longest.amount}>{words?.amount ?? numbers.amount(0)}</Steady>
      </p>
      <p className="line-next-hint">
        <Steady longest={longest.hint}>{words?.hint ?? labels.empty}</Steady>
      </p>
    </div>
  );
}

/** Both ends of what is possible, or what changed since the time before. */
function Ends({ chart: { words, labels, longest } }: Piece) {
  const rows = words?.rows ?? [[labels.atMost, '–'], [labels.atLeast, '–']];
  return (
    <dl className="line-next-ends" style={{ '--length': longest.row.length } as CSSProperties}>
      {rows.map(([name, amount], i) => (
        <div key={i}>
          <dt title={name}>{name}</dt>
          <dd>{amount}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The drawing with its scale. Pointing anywhere in it reads a time, and so do the arrow keys of the slider inside. */
export function Plot({ chart, hasStrip, children }: Piece & { hasStrip?: boolean; children: ReactNode }) {
  const { props, moments, moment, words, at, pick, scale, numbers, labels, past, width } = chart;
  const count = moments.length;
  if (!moment || !words) return <div className="line-next-box"><div className="line-next-plot" style={{ height: props.height }} /></div>;

  const point = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    pick(Math.max(0, Math.min(count - 1, Math.floor(((event.clientX - box.left) / box.width) * count))));
  };
  const slider = (event: { currentTarget: HTMLElement }) => event.currentTarget.querySelector('input');
  const marks = [scale.top, scale.bottom].map((mark) => (mark === undefined ? '' : numbers.compact(mark)));
  const place = placeWords({ width, at, count, past, hasStrip, mark: widthOf(longest(marks)), word: widthOf(labels.expected) });

  return (
    <div className="line-next-box" data-below={scale.bottom === undefined ? undefined : true}>
      <div
        ref={chart.setPlot}
        className="line-next-plot"
        dir="ltr"
        style={
          {
            '--from': `${(at / count) * 100}%`,
            '--to': `${((at + 1) / count) * 100}%`,
            '--middle': `${((at + 0.5) / count) * 100}%`,
            '--y': `${scale.y(moment.amount)}%`,
            '--high': `${scale.y(moment.high)}%`,
            '--low': `${scale.y(moment.low)}%`,
            height: props.height,
          } as CSSProperties
        }
        data-is={moment.isNext ? 'next' : 'past'}
        onPointerDown={point}
        onPointerMove={point}
        onPointerLeave={(event) => slider(event) !== document.activeElement && pick(null)}
        onMouseDown={(event) => {
          event.preventDefault();
          slider(event)?.focus({ preventScroll: true });
        }}
      >
        <div aria-hidden="true">
          {scale.top !== undefined && (
            <div className="line-next-rule" style={{ top: 0 }}>
              <span data-over={place.isMarkOver || undefined} style={{ left: place.mark }}>{marks[0]}</span>
            </div>
          )}
          {scale.bottom !== undefined && (
            <>
              <div className="line-next-rule is-low">
                <span data-over={place.isMarkOver || undefined} style={{ left: place.mark }}>{marks[1]}</span>
              </div>
              <div className="line-next-rule is-zero" style={{ top: `${scale.y(0)}%` }} />
            </>
          )}
          {place.word !== undefined && (
            <span className="line-next-expected" style={{ left: place.word }}>
              {labels.expected}
            </span>
          )}
        </div>
        {children}
        <Names chart={chart} spill={hasStrip ? 5 : 0} />
        <input
          type="range"
          className="line-next-slider"
          min={0}
          max={count - 1}
          value={at}
          aria-label={props.title}
          aria-valuetext={[words.hint, words.amount, ...words.rows.map((row) => row.join(' '))].join(', ')}
          onChange={(event) => pick(Number(event.target.value))}
          onBlur={() => pick(null)}
        />
      </div>
    </div>
  );
}

/** Where the number of the scale and the word 'Expected' stand, in pixels. The strip of Sheet comes forward, so both step aside for it. */
function placeWords({ width, at, count, past, hasStrip, mark, word }: { width: number; at: number; count: number; past: number; hasStrip?: boolean; mark: number; word: number }) {
  const room = width / count;
  const strip = hasStrip ? { from: at * room - 5, to: (at + 1) * room + 5 } : { from: -99, to: -99 };
  const meets = (left: number, size: number, other: { from: number; to: number }) => left < other.to + 6 && left + size > other.from - 6;
  let markAt = 14;
  let isMarkOver = false;
  if (mark && meets(markAt, mark, strip)) {
    isMarkOver = strip.to + 12 + mark > width - 8;
    if (!isMarkOver) markAt = strip.to + 12;
  }
  const taken = [strip, mark ? { from: markAt, to: markAt + mark + 4 } : strip];
  const begin = past * room;
  const spots = [begin + 12, ...taken.map(({ to }) => to + 12), strip.from - 9 - word, width - 10 - word];
  const free = spots.find((left) => left >= begin + 3 && left + word <= width - 8 && !taken.some((other) => meets(left, word, other)));
  return { mark: markAt, isMarkOver, word: past < count ? free : undefined };
}

/** An SVG that is stretched over the drawing. Its unit is one percent of the width and of the height. */
export function Drawing({ children }: { children: ReactNode }) {
  return (
    <svg className="line-next-drawing" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {children}
    </svg>
  );
}

/** The line that happened, the dotted one that is likely, and the band between the least and the most. */
export function Lines({ chart: { shapes } }: Piece) {
  if (!shapes) return null;
  return (
    <>
      <path className="line-next-band" d={shapes.band} />
      <path className="line-next-line is-next" d={shapes.nextLine} />
      <path className="line-next-line" d={shapes.line} />
    </>
  );
}

/** The bar from the least to the most, and a ring on the amount. */
export function Spot() {
  return (
    <>
      <i className="line-next-reach" />
      <i className="line-next-dot" />
    </>
  );
}

/** The names under the times. The one you are on always shows, and those it would touch step aside. */
function Names({ chart: { moments, at, width }, spill }: Piece & { spill: number }) {
  const half = (i: number) => (widthOf(moments[i]!.name) * (i === at ? 1.06 : 1)) / 2 + (i === at ? 9 : 4);
  // The first and the last one stay inside the drawing, or reach out of it as far as the strip does
  const left = (i: number) => Math.max(half(i) - spill, Math.min(width - half(i) + spill, ((i + 0.5) / moments.length) * width));
  return (
    <div className="line-next-names" aria-hidden="true">
      {namesWithRoom(moments.length, at, left, half).map((i) => (
        <span key={i} className={i === at ? 'is-chosen' : undefined} style={{ left: `${(left(i) / width) * 100}%` }}>
          {moments[i]!.name}
        </span>
      ))}
    </div>
  );
}

/** All amounts as a table, for screen readers only. It is not drawn again while you point. */
const Table = memo(function Table({ props, data: { moments, labels, numbers } }: Pick<LineNextChart, 'props' | 'data'>) {
  if (!moments.length) return null;
  return (
    <div className="line-next-table">
      <table>
        <caption>
          {props.title}, {props.series.name}
        </caption>
        <thead>
          <tr>
            {[labels.time, labels.happened, labels.atLeast, labels.likely, labels.atMost].map((head) => (
              <th key={head} scope="col">
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {moments.map(({ full, isNext, amount, low, high }, i) => (
            <tr key={i}>
              <th scope="row">{full}</th>
              {(isNext ? [undefined, low, amount, high] : [amount, undefined, undefined, undefined]).map((cell, k) => (
                <td key={k}>{cell === undefined ? '' : numbers.amount(cell)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
});
