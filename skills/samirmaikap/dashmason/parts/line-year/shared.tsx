import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { readYear } from './data';
import type { LineYearProps } from './data';
import './shared.css';

export type { LinePoint, LineSeries, LineYearLabels, LineYearProps } from './data';

/** What all designs share: the numbers, and what is chosen. `size` is 1 where months are chosen, and 3 where three of them go together. */
export function useLineYear(props: LineYearProps, size: 1 | 3) {
  const { title, series, compareWith, now, format, currency, locale, timeZone, labels, selected, defaultSelected, onSelect } = props;
  const id = useId();
  const words = JSON.stringify(labels);
  const year = useMemo(
    () => readYear({ title, series, compareWith, now, format, currency, locale, timeZone, labels: words && JSON.parse(words) }),
    [title, series, compareWith, now, format, currency, locale, timeZone, words],
  );
  const [own, setOwn] = useState(defaultSelected);
  /** What can be chosen: places of months, or numbers of quarters. */
  const choices = useMemo(() => [...new Set(year.known.map((place) => Math.floor(place / size)))], [year, size]);
  const wanted = Math.floor(year.placeOf(selected ?? own) / size);
  // At first the best month, or the three months of today
  const chosen = choices.includes(wanted) ? wanted : size === 1 ? year.best : (choices.at(-1) ?? 0);
  const choose = (choice: number) => {
    if (choice === chosen || !choices.includes(choice)) return;
    const month = year.isoOf(choice * size);
    setOwn(month);
    onSelect?.(month);
  };
  return { ...year, id, title, choices, chosen, choose };
}

export type LineYearChart = ReturnType<typeof useLineYear>;

export function Card({ chart, className, children }: { chart: LineYearChart; className: string; children: ReactNode }) {
  const isEmpty = !chart.known.length;
  return (
    <section className={`line-year ${className}`} aria-labelledby={chart.id}>
      <div className="line-year-card" data-empty={isEmpty || undefined}>
        {children}
      </div>
      {!isEmpty && <Table chart={chart} />}
    </section>
  );
}

/** All numbers, for screen readers. */
const Table = ({ chart: { title, long, values, before, names, labels, monthName, write } }: { chart: LineYearChart }) => (
  <div className="line-year-table">
    <table>
      <caption>{title}</caption>
      <thead>
        <tr>
          <th scope="col">{labels.time}</th>
          <th scope="col">{names[0]}</th>
          {before && <th scope="col">{names[1]}</th>}
        </tr>
      </thead>
      <tbody>
        {long.map((month, place) => (
          <tr key={month}>
            <th scope="row">{monthName(place)}</th>
            <td>{write(values[place]!)}</td>
            {before && <td>{write(before[place]!)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

type HeadProps = { chart: LineYearChart; value: number | null; when: string; before?: number | null; className?: string; style?: CSSProperties };

/** Title, large figure, and what it stands for. */
export function Head({ chart, value, when, before, className = '', style }: HeadProps) {
  const { id, title, labels, known, write, lastYear } = chart;
  const figure = known.length ? write(value) : labels.empty;
  return (
    <header className={`line-year-head ${className}`} style={style}>
      <h3 id={id}>{title}</h3>
      <strong style={{ '--length': figure.length } as CSSProperties}>{figure}</strong>
      <p>{known.length ? [when, lastYear(before)].filter(Boolean).join(', ') : labels.wait}</p>
    </header>
  );
}

/** What brings a group of `Choice` to life: one press of Tab goes in, the arrow keys choose. */
export function useChoices({ id, choose }: LineYearChart) {
  const press = (target: EventTarget) => {
    const choice = (target as Element).closest('[data-choice]')?.getAttribute('data-choice');
    if (choice != null) choose(Number(choice));
  };
  return {
    role: 'radiogroup',
    'aria-labelledby': id,
    onClick: ({ target }: MouseEvent) => press(target),
    onKeyDown(event: KeyboardEvent<HTMLElement>) {
      const buttons = [...event.currentTarget.querySelectorAll<HTMLElement>('[role=radio]:not(:disabled)')];
      const at = buttons.findIndex((button) => button === event.target);
      const next = { ArrowRight: at + 1, ArrowDown: at + 1, ArrowLeft: at - 1, ArrowUp: at - 1, Home: 0, End: -1 }[event.key];
      if (at < 0 || next === undefined || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      const button = buttons.at(next % buttons.length)!;
      button.focus();
      press(button);
    },
  };
}

type ChoiceProps = { chart: LineYearChart; choice: number; label: string; className: string; style?: CSSProperties; children?: ReactNode };

/** The button of one month, or of three. Without a number it cannot be chosen. */
export function Choice({ chart, choice, label, className, style, children }: ChoiceProps) {
  const isOn = choice === chart.chosen;
  return (
    <button
      type="button"
      role="radio"
      className={`${className}${isOn ? ' is-on' : ''}`}
      data-choice={choice}
      disabled={!chart.choices.includes(choice)}
      aria-checked={isOn}
      aria-label={label}
      tabIndex={isOn ? 0 : -1}
      style={style}
    >
      {children}
    </button>
  );
}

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

/**
 * Numbers that glide to a new goal, or are there at once with reduced motion.
 * On a circle that is `round` long they go the short way.
 */
export function useGlide(goal: number[], time: number, round?: number) {
  const [now, setNow] = useState(goal);
  const latest = useRef(goal);
  const key = goal.join();
  useEffect(() => {
    const from = latest.current;
    if (from.join() === key) return;
    const to = goal.map((value, i) => {
      if (!round) return value;
      const way = (value - from[i]!) % round;
      return from[i]! + way - Math.round(way / round) * round;
    });
    const isStill = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const part = isStill ? 1 : Math.max(0, Math.min(1, (now - start) / time));
      latest.current = part < 1 ? to.map((value, i) => from[i]! + (value - from[i]!) * (1 - (1 - part) ** 3)) : goal;
      setNow(latest.current);
      if (part < 1) frame = requestAnimationFrame(step);
    };
    step(start);
    return () => cancelAnimationFrame(frame);
  }, [key, time, round]);
  return now;
}
