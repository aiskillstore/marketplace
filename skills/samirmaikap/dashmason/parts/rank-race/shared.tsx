import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';
import { readRace } from './data';
import type { RankRaceProps, Row } from './data';
import './shared.css';

export type { RankRaceLabels, RankRacePoint, RankRaceProps, RankRaceSeries } from './data';

/** What all designs share: the numbers, and which row and which moment are chosen. */
export function useRankRace(props: RankRaceProps) {
  const { title, series, now, format, currency, locale, timeZone, labels, selected, defaultSelected, onSelect, time, defaultTime, onTimeChange } = props;
  const id = useId();
  const words = JSON.stringify(labels);
  const data = useMemo(
    () => readRace({ title, series, now, format, currency, locale, timeZone, labels: words && JSON.parse(words) }),
    [title, series, now, format, currency, locale, timeZone, words],
  );
  const [ownRow, setOwnRow] = useState(defaultSelected);
  const [ownTime, setOwnTime] = useState(defaultTime);

  const found = data.find(time ?? ownTime);
  const at = found < 0 ? data.last : found;
  const name = selected ?? ownRow;
  const chosen = data.rows.find((row) => row.name === name) ?? data.order(data.last)[0];

  /** Chooses a row, a moment or both. */
  const choose = (row: Row | undefined, moment = at) => {
    if (row && row !== chosen) {
      setOwnRow(row.name);
      onSelect?.(row.name);
    }
    const next = data.moments[moment];
    if (next && moment !== at) {
      setOwnTime(next.x);
      onTimeChange?.(next.x);
    }
  };
  return { id, data, chosen, at, choose };
}

export type Chart = ReturnType<typeof useRankRace>;

export function Card({ chart, className, children }: { chart: Chart; className: string; children: ReactNode }) {
  return (
    <section className={`rank-race ${className}`} aria-labelledby={chart.id}>
      <div className="rank-race-card">{children}</div>
    </section>
  );
}

/** For a group of radio buttons. One press of Tab goes in, and the arrow keys, Home and End choose. */
export function walk(event: KeyboardEvent<HTMLElement>) {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const buttons = [...event.currentTarget.querySelectorAll<HTMLElement>('[role=radio]')];
  const here = buttons.findIndex((button) => button === event.target);
  const next = { ArrowRight: here + 1, ArrowDown: here + 1, ArrowLeft: here - 1, ArrowUp: here - 1, Home: 0, End: -1 }[event.key];
  if (here < 0 || next === undefined) return;
  event.preventDefault();
  const button = buttons.at(next % buttons.length)!;
  button.focus({ preventScroll: true });
  button.click();
}

/**
 * A row that is wider than its card moves so far that a part of it can be seen: from `start` to `end`, as shares of its whole width.
 * It glides when another moment is chosen, and only then. The page never moves.
 */
export function useInSight(at: number, start: number, end: number) {
  const ref = useRef<HTMLDivElement>(null);
  const shownAt = useRef(at);
  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    let behavior: ScrollBehavior = shownAt.current === at ? 'instant' : 'auto';
    shownAt.current = at;
    const observer = new ResizeObserver(() => {
      const { scrollLeft, clientWidth, scrollWidth } = box;
      const [from, to] = [start * scrollWidth, end * scrollWidth];
      const left = from < scrollLeft ? from : Math.max(scrollLeft, to - clientWidth);
      if (left !== scrollLeft) box.scrollTo({ left, behavior });
      behavior = 'instant';
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [at, start, end]);
  return ref;
}
