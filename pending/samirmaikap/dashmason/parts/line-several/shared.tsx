import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { readSeries } from './data';
import type { LineSeveralProps, Row } from './data';
import './shared.css';

export type { LinePoint, LineSeveralLabels, LineSeveralProps, LineSeveralSeries } from './data';

/** What all designs share: the numbers, and which series is the chosen one. */
export function useLineSeveral(props: LineSeveralProps) {
  const { title, series, now, format, currency, locale, timeZone, labels, selected, defaultSelected, onSelect } = props;
  const id = useId();
  const words = JSON.stringify(labels);
  const data = useMemo(
    () => readSeries({ title, series, now, format, currency, locale, timeZone, labels: words && JSON.parse(words) }),
    [title, series, now, format, currency, locale, timeZone, words],
  );
  const [own, setOwn] = useState(defaultSelected);
  const find = (name?: string) => data.rows.find((row) => row.name === name && row.known.length);
  const chosen = find(selected ?? own) ?? data.first;
  const choose = (row?: Row) => {
    if (!row?.known.length || row === chosen) return;
    setOwn(row.name);
    onSelect?.(row.name);
  };
  return { ...data, id, title, chosen, choose };
}

export type LineSeveralChart = ReturnType<typeof useLineSeveral>;

/** Five colours, and the same five paler from the sixth series on. */
export const colourOf = ({ index }: Row) => `is-${(index % 10) + 1}`;

export function Card({ chart, className, children }: { chart: LineSeveralChart; className: string; children: ReactNode }) {
  const { title, rows, moments, labels } = chart;
  // It never changes while a reader chooses, and with many points it is the largest part of the page
  const table = useMemo(() => <Table chart={chart} />, [title, rows, moments, labels]);
  return (
    <section className={`line-several ${className}`} aria-labelledby={chart.id}>
      <div className="line-several-card" data-empty={!chart.chosen || undefined}>
        {children}
      </div>
      {moments.length > 0 && table}
    </section>
  );
}

/** All numbers, for screen readers. */
const Table = ({ chart: { title, rows, moments, labels, numbers } }: { chart: LineSeveralChart }) => (
  <div className="line-several-table">
    <table>
      <caption>{title}</caption>
      <thead>
        <tr>
          <th scope="col">{labels.time}</th>
          {rows.map(({ name }) => (
            <th key={name} scope="col">
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {moments.map(({ time, long }, i) => (
          <tr key={time}>
            <th scope="row">{long}</th>
            {rows.map(({ name, values }) => (
              <td key={name}>{values[i] == null ? labels.noData : numbers.value(values[i]!)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

/** Title, large figure and one sentence about the chosen series. */
export function Head({ chart }: { chart: LineSeveralChart }) {
  const { chosen, labels } = chart;
  const { figure, words } = chosen ? chart.headline(chosen) : { figure: labels.empty, words: labels.wait };
  return (
    <header className="line-several-head">
      <h3 id={chart.id}>{chart.title}</h3>
      <strong>{figure}</strong>
      <p>{words}</p>
    </header>
  );
}

/** What brings a list of `Choice` to life: one press of Tab goes in, the arrow keys choose. */
export function useChoices({ id, rows, choose }: LineSeveralChart) {
  const rowAt = (target: EventTarget) => rows[Number((target as Element).closest('[data-series]')?.getAttribute('data-series') ?? -1)];
  return {
    role: 'radiogroup',
    'aria-labelledby': id,
    onClick: ({ target }: MouseEvent) => choose(rowAt(target)),
    onKeyDown(event: KeyboardEvent<HTMLElement>) {
      const buttons = [...event.currentTarget.querySelectorAll<HTMLElement>('[role=radio]:not(:disabled)')];
      const at = buttons.findIndex((button) => button === event.target);
      const next = { ArrowRight: at + 1, ArrowDown: at + 1, ArrowLeft: at - 1, ArrowUp: at - 1, Home: 0, End: -1 }[event.key];
      if (at < 0 || next === undefined || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      const button = buttons.at(next % buttons.length)!;
      button.focus();
      choose(rowAt(button));
    },
  };
}

type ChoiceProps = { chart: LineSeveralChart; row: Row; className: string; at?: number; style?: CSSProperties; children: ReactNode };

/** The button of one series. A series without numbers cannot be chosen. */
export function Choice({ chart, row, className, at, style, children }: ChoiceProps) {
  const isOn = chart.chosen === row;
  return (
    <button
      type="button"
      role="radio"
      className={`${className} ${colourOf(row)}${isOn ? ' is-on' : ''}`}
      data-series={row.index}
      disabled={!row.known.length}
      aria-checked={isOn}
      aria-label={chart.spoken(row, at)}
      tabIndex={isOn ? 0 : -1}
      style={style}
    >
      {children}
    </button>
  );
}

/** A line of the list under a drawing: colour, name and growth. */
export const Entry = ({ chart, row }: { chart: LineSeveralChart; row: Row }) => (
  <>
    <i />
    <span className="line-several-small">{row.name}</span>
    <b>{chart.readings[row.index]!.growth}</b>
  </>
);

/** The width of an element. On the server, and until it is known, the smallest one a chart is made for: what fits there fits everywhere. */
export function useWidth(smallest: number) {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [width, setWidth] = useState(smallest);
  useEffect(() => {
    if (!element) return;
    const observer = new ResizeObserver(() => {
      // In a closed tab nothing has a size. The last one stays, so the chart is right in the moment the tab opens
      if (element.offsetWidth) setWidth(Math.max(200, element.offsetWidth));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return [width, setElement] as const;
}

/** How much each series is the chosen one, from 0 to 1. A new one grows softly, or at once with reduced motion. */
export function useWeights(count: number, chosen: number) {
  const target = useMemo(() => Array.from({ length: count }, (_, i) => Number(i === chosen)), [count, chosen]);
  const [weights, setWeights] = useState(target);
  const latest = useRef(target);
  useEffect(() => {
    const from = latest.current;
    if (from === target) return;
    let frame = 0;
    const start = performance.now();
    const time = from.length !== count || matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 420;
    const step = (now: number) => {
      const part = time ? Math.max(0, Math.min(1, (now - start) / time)) : 1;
      latest.current = part < 1 ? target.map((to, i) => from[i]! + (to - from[i]!) * (1 - (1 - part) ** 3)) : target;
      setWeights(latest.current);
      if (part < 1) frame = requestAnimationFrame(step);
    };
    step(start);
    return () => cancelAnimationFrame(frame);
  }, [target, count]);
  return weights.length === count ? weights : target;
}

/** The soft shadow of the chosen shape. It is part of the drawing, because Safari leaves out what CSS does to a part of one. */
export const Shadow = ({ id, down, blur, depth }: { id: string; down: number; blur: number; depth: number }) => (
  <filter id={id} x="-30%" y="-50%" width="160%" height="200%" colorInterpolationFilters="sRGB">
    <feDropShadow className="line-several-shadow" dx="0" dy={down} stdDeviation={blur} floodOpacity={depth} />
  </filter>
);

/** The chosen series is drawn last, so it lies on top. */
export const inOrder = <Shape extends { row: Row }>(shapes: Shape[], chosen?: Row) =>
  [...shapes].sort((a, b) => Number(a.row === chosen) - Number(b.row === chosen) || b.row.index - a.row.index);
