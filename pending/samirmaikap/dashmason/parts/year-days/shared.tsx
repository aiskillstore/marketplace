import { memo, useEffect, useId, useMemo, useState } from 'react';
import type { CSSProperties, KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { clamp, readYear } from './data';
import type { Day, YearDaysContent, YearDaysProps } from './data';
import './shared.css';

export type { DayPoint, DaySeries, YearDaysLabels, YearDaysProps } from './data';

/** What all designs share: the numbers, and the day that is chosen. */
export function useYearDays({ selected, defaultSelected, onSelect, ...content }: YearDaysProps) {
  // Many apps make new lists all the time. Only other numbers or words make a new drawing
  const key = JSON.stringify(content);
  const year = useMemo(() => readYear(JSON.parse(key) as YearDaysContent), [key]);
  // Safe inside url(#…) in every browser
  const id = useId().replace(/\W/g, '');
  const [own, setOwn] = useState(defaultSelected);
  const chosen = year.days[year.placeOf(selected ?? own) ?? year.home];
  const choose = (index: number) => {
    const day = year.days[clamp(index, 0, year.days.length - 1)];
    if (!day || day === chosen) return;
    setOwn(day.iso);
    onSelect?.(day.iso);
  };
  return { ...year, year, id, title: content.title, chosen, choose };
}

export type YearDaysChart = ReturnType<typeof useYearDays>;

/** The card of the three drawings: the chosen day in large words, the sum of all days, and the drawing. */
export function Card({ chart, className, children }: { chart: YearDaysChart; className: string; children: ReactNode }) {
  const { id, title, labels, isEmpty, chosen, say, span, total, numbers } = chart;
  return (
    <section className={`year-days ${className}`} aria-labelledby={`${id}-title`}>
      <div className="year-days-card">
        <header className="year-days-head">
          <h3 id={`${id}-title`}>{title}</h3>
          <strong>{isEmpty || !chosen ? labels.empty : chosen.name}</strong>
          <p>{isEmpty || !chosen ? labels.wait : say(chosen)}</p>
          {total !== null && (
            <div className="year-days-total">
              <p>{span}</p>
              <b>{numbers.full(total)}</b>
            </div>
          )}
        </header>
        {!isEmpty && children}
      </div>
      {!isEmpty && <Table chart={chart} />}
    </section>
  );
}

/** Each month with its sum and its best day, for screen readers. */
export const Table = ({ chart: { title, labels, months, amount, say } }: { chart: YearDaysChart }) => (
  <div className="year-days-table">
    <table>
      <caption>{title}</caption>
      <thead>
        <tr>
          <th scope="col">{labels.month}</th>
          <th scope="col">{labels.sum}</th>
          <th scope="col">{labels.top}</th>
        </tr>
      </thead>
      <tbody>
        {months.map(({ long, total, best }) => (
          <tr key={long}>
            <th scope="row">{long}</th>
            <td>{amount(total)}</td>
            <td>{best ? `${best.long}, ${say(best)}` : labels.noData}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

/** The width of an element. On the server, and until it is known, the smallest one a chart is made for: what fits there fits everywhere. */
export function useWidth(smallest: number) {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [width, setWidth] = useState(smallest);
  useEffect(() => {
    if (!element) return;
    const observer = new ResizeObserver(() => {
      // In a closed tab nothing has a size. The last one stays, so the chart is right in the moment the tab opens
      if (element.offsetWidth) setWidth(Math.max(260, element.offsetWidth));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);
  return [width, setElement] as const;
}

type DrawingProps = {
  chart: YearDaysChart;
  width: number;
  height: number;
  /** What lies under the days. */
  children?: ReactNode;
  /** Each day in the order of the year. */
  days: DayShape[];
  /** What lies over them. */
  over?: ReactNode;
  /** The chosen day, drawn once more on top of all others. */
  lift: ReactNode;
};

export type DayShape = {
  shape: ReactNode;
  /** A strong day is light and carries dark words. */
  isLight?: boolean;
};

/**
 * All days as one group of buttons. One press of Tab goes in, to the chosen day. The arrow keys walk from there:
 * left and right a day, up and down a week, Home and End to the ends, Escape back to where it began.
 */
export function Drawing({ chart, width, height, children, days, over, lift }: DrawingProps) {
  const { title, chosen, choose, home, say } = chart;
  // A press with the mouse shows no ring. The next key brings it back
  const [isMouse, setMouse] = useState(false);
  const last = days.length - 1;
  const now = chosen?.index ?? 0;

  const go = (index: number, group: Element) => {
    choose(index);
    group.querySelector<SVGElement>(`[data-day="${clamp(index, 0, last)}"]`)?.focus({ preventScroll: true });
  };
  const press = ({ target, currentTarget }: MouseEvent) => {
    const hit = (target as Element).closest('[data-day], [data-hit]');
    const index = hit?.getAttribute('data-day') ?? hit?.getAttribute('data-hit');
    if (index != null) go(Number(index), currentTarget);
  };
  const walk = (event: KeyboardEvent) => {
    setMouse(false);
    const next = { ArrowRight: now + 1, ArrowLeft: now - 1, ArrowDown: now + 7, ArrowUp: now - 7, Home: 0, End: last, Escape: home, Enter: now, ' ': now }[event.key];
    if (next === undefined || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    go(next, event.currentTarget);
  };

  return (
    <svg
      className={`year-days-drawing${isMouse ? ' is-mouse' : ''}`}
      viewBox={`0 0 ${width} ${height}`}
      style={{ '--drawn': `${width}px` } as CSSProperties}
      role="group"
      aria-label={title}
      onPointerDown={() => setMouse(true)}
      onClick={press}
      onKeyDown={walk}
    >
      <g aria-hidden="true">{children}</g>
      {chart.days.map((day, i) => (
        <DayButton key={day.iso} day={day} label={`${day.long}, ${say(day)}`} isChosen={i === now} isLight={days[i]!.isLight ?? false}>
          {days[i]!.shape}
        </DayButton>
      ))}
      {over && <g aria-hidden="true">{over}</g>}
      <g key={now} className="year-days-lift" aria-hidden="true">
        {lift}
      </g>
    </svg>
  );
}

type DayButtonProps = { day: Day; label: string; isChosen: boolean; isLight: boolean; children: ReactNode };

/** Memo: a press draws only two of 365 days again. */
const DayButton = memo(function DayButton({ day, label, isChosen, isLight, children }: DayButtonProps) {
  return (
    <g role="button" tabIndex={isChosen ? 0 : -1} aria-pressed={isChosen} aria-label={label} className={isLight ? 'is-light' : undefined} data-day={day.index}>
      {children}
    </g>
  );
});

/** The figure of a day, and its date under it. `y` is the middle of both. */
export const DayWords = ({ x, y, figure, date }: { x: number; y: number; figure: { text: string; size: number }; date: string }) => (
  <>
    <text className="year-days-figure" x={x} y={y + 3} style={{ fontSize: figure.size }}>
      {figure.text}
    </text>
    <text className="year-days-date" x={x} y={y + 18.5}>
      {date}
    </text>
  </>
);

/** A shadow as an SVG filter: Safari draws a CSS filter inside a drawing in the wrong place, or not at all. */
export const Shadow = ({ id, x = 0, y, blur, strength }: { id: string; x?: number; y: number; blur: number; strength: number }) => (
  <filter id={id} x="-50%" y="-50%" width="200%" height="200%">
    <feDropShadow dx={x} dy={y} stdDeviation={blur} floodColor="black" floodOpacity={strength} />
  </filter>
);
