import { memo, useMemo, useState } from 'react';
import type { CSSProperties, KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { clamp } from './data';
import type { Day, Month, Year } from './data';
import { widthOf } from './drawing';
import { Table, useWidth, useYearDays } from './shared';
import type { YearDaysProps } from './shared';
import './everyday.css';

/** The card that Soft, Sheet and Two-tone share: the chosen day in front, and under it a calendar with one small square for each day. */
export function EverydayYear({ className, ...props }: YearDaysProps & { className: string }) {
  const chart = useYearDays(props);
  const { year, id, title, labels, pages, isEmpty, chosen, amount, compare, span, total, numbers, weekStart } = chart;
  const [pointed, point] = useState<number>();
  const [width, box] = useWidth(300);
  const day = (pointed === undefined ? undefined : year.days[pointed]) ?? chosen;
  const { sentence, sign } = day ? compare(day) : { sentence: '', sign: 'none' as const };

  // The longest words hold their room, so nothing jumps while you point
  const longest = useMemo(() => {
    const widest = (texts: string[]) => texts.reduce((a, b) => (widthOf(b, 14) > widthOf(a, 14) ? b : a), '');
    return { amount: widest(year.days.map(({ value }) => year.amount(value))), sentence: widest(year.days.map((day) => year.compare(day).sentence)) };
  }, [year]);

  // The sums in full, if there is room for all of them, else all short
  const room = width / (width < 512 ? 2 : 4) - 74;
  const totals = pages.flatMap(({ total }) => (total === null ? [] : [total]));
  const write = totals.every((sum) => widthOf(numbers.full(sum), 14) <= room) ? numbers.full : numbers.brief;
  const toneOf = useMemo(() => tonesOf(year), [year]);

  return (
    <section className={`year-days year-days-everyday ${className}`} aria-labelledby={`${id}-title`}>
      <div className="year-days-card">
        <h3 id={`${id}-title`}>{title}</h3>
        <div className="year-days-front">
          <span className="year-days-icon">
            <Icon path="M4 6h16v14H4zM4 10.5h16M8.5 3.5v4M15.5 3.5v4" />
          </span>
          <div>
            {!isEmpty && <span className="year-days-when">{day?.name}</span>}
            <b style={{ '--length': (isEmpty ? labels.empty : longest.amount).length } as CSSProperties}>{isEmpty || !day ? labels.empty : amount(day.value)}</b>
            <span className="year-days-sentence" data-longest={isEmpty ? undefined : longest.sentence}>
              <span>
                {sign !== 'none' && <Icon path={signs[sign]} />}
                {isEmpty ? labels.wait : capital(sentence)}
              </span>
            </span>
          </div>
        </div>
        <Calendar chart={chart} point={point} box={box}>
          {pages.map((month) => (
            <Page
              key={month.long}
              month={month}
              sum={month.total === null ? undefined : write(month.total)}
              toneOf={toneOf}
              weekStart={weekStart}
              isOn={!isEmpty && month.index === chosen?.month}
              here={!isEmpty && month.index === day?.month ? day.number : undefined}
            />
          ))}
        </Calendar>
        {!isEmpty && total !== null && (
          <div className="year-days-foot">
            <p>
              {span}
              <b>{widthOf(numbers.full(total), 17) + widthOf(span, 15) < width - 24 ? numbers.full(total) : numbers.brief(total)}</b>
            </p>
            <p className="year-days-scale">
              <span>{labels.few}</span>
              {[1, 2, 3, 4].map((step) => (
                <i key={step} className={`is-${step}`} />
              ))}
              <span>{labels.many}</span>
            </p>
          </div>
        )}
      </div>
      {!isEmpty && <Table chart={chart} />}
    </section>
  );
}

const signs = {
  best: 'M12 4l2.5 5.1 5.6.8-4 3.95.9 5.55-5-2.6-5 2.6.95-5.55-4-3.95 5.55-.8z',
  up: 'M6 18L18 6M9 6h9v9',
  down: 'M6 6l12 12M18 9v9H9',
};

const Icon = ({ path }: { path: string }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d={path} />
  </svg>
);

/** A sentence that stands alone begins with a capital letter. */
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Four steps from the weakest days to the strongest. A closed day is an outline, a day without a number a dot. */
function tonesOf({ sizeAt }: Year) {
  const steps = [sizeAt(0.3), sizeAt(0.72), sizeAt(0.9)];
  return ({ value, size }: Day) => (value === null ? 'is-gone' : !size ? 'is-shut' : `is-${1 + steps.filter((step) => size > step).length}`);
}

type PageProps = {
  month: Month;
  sum: string | undefined;
  toneOf: (day: Day) => string;
  weekStart: number;
  /** The chosen day is in this month. */
  isOn: boolean;
  /** The day that is chosen or pointed at, if it is in this month. */
  here: number | undefined;
};

/** One month of the calendar. Memo: a press draws only two of twelve again. */
const Page = memo(function Page({ month, sum, toneOf, weekStart, isOn, here }: PageProps) {
  const { short, length, start, days } = month;
  return (
    <div className={`year-days-month${isOn ? ' is-on' : ''}${days.length ? '' : ' is-empty'}`} data-month={days.length ? month.index : undefined}>
      <span className="year-days-name">
        <span>{short}</span>
        {sum && <span className="year-days-sum">{sum}</span>}
      </span>
      <span className="year-days-squares">
        {Array.from({ length }, (_, i) => {
          const day = days.find(({ number }) => number === i + 1);
          return (
            <i
              key={i}
              className={`${day ? toneOf(day) : 'is-gone'}${here === i + 1 ? ' is-here' : ''}`}
              data-day={day?.index}
              style={i ? undefined : { gridColumnStart: ((start - weekStart + 7) % 7) + 1 }}
            />
          );
        })}
      </span>
    </div>
  );
});

type CalendarProps = {
  chart: ReturnType<typeof useYearDays>;
  /** The day under the mouse, or none. */
  point: (day: number | undefined) => void;
  box: (element: HTMLElement | null) => void;
  children: ReactNode;
};

/**
 * The calendar is one slider with a place for each day, so the browser itself knows its keys and reads it out.
 * Up and down go a week, Page Up and Page Down a month, Escape back to where it began. Pointing shows a day, a press keeps it.
 */
function Calendar({ chart, point, box, children }: CalendarProps) {
  const { title, days, months, isEmpty, chosen, choose, home, amount, compare } = chart;
  // A press with the mouse shows no ring. The next key brings it back
  const [isMouse, setMouse] = useState(false);
  if (isEmpty || !chosen)
    return (
      <div className="year-days-calendar" ref={box}>
        <div className="year-days-months">{children}</div>
      </div>
    );

  /** The day under the pointer, or the nearest one in the same month. */
  const find = ({ target, clientX, clientY }: MouseEvent) => {
    const month = (target as Element).closest('[data-month]');
    let [near, least]: [number | undefined, number] = [undefined, Infinity];
    for (const square of month?.querySelectorAll('[data-day]') ?? []) {
      const { left, top, width, height } = square.getBoundingClientRect();
      const away = Math.hypot(clientX - left - width / 2, clientY - top - height / 2);
      if (away < least) [near, least] = [Number(square.getAttribute('data-day')), away];
    }
    return near;
  };
  const keep = (index: number) => {
    point(undefined);
    choose(index);
  };
  /** The same day some months on, or the last one if that month is shorter. */
  const monthsOn = (by: number) => {
    const own = months[chosen.month + by]?.days;
    if (!own) return by < 0 ? 0 : days.length - 1;
    return (own.find(({ number }) => number === chosen.number) ?? own.at(chosen.number < own[0]!.number ? 0 : -1)!).index;
  };
  const walk = (event: KeyboardEvent) => {
    setMouse(false);
    const next = { ArrowUp: chosen.index - 7, ArrowDown: chosen.index + 7, PageUp: monthsOn(-1), PageDown: monthsOn(1), Escape: home }[event.key];
    if (next === undefined || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    keep(clamp(next, 0, days.length - 1));
  };

  return (
    <div
      className="year-days-calendar"
      ref={box}
      onPointerMove={(event) => point(find(event))}
      onPointerLeave={() => point(undefined)}
      onPointerDown={() => setMouse(true)}
      onClick={(event) => {
        const day = find(event);
        if (day !== undefined) keep(day);
        event.currentTarget.querySelector('input')?.focus({ preventScroll: true });
      }}
    >
      <div className="year-days-months" aria-hidden="true">
        {children}
      </div>
      <input
        type="range"
        className={isMouse ? 'is-mouse' : undefined}
        min={0}
        max={days.length - 1}
        value={chosen.index}
        aria-label={title}
        aria-valuetext={[chosen.long, amount(chosen.value), compare(chosen).sentence].filter(Boolean).join(', ')}
        onChange={({ target }) => keep(Number(target.value))}
        onKeyDown={walk}
      />
    </div>
  );
}
