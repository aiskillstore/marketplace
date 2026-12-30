'use client';

import { useState } from 'react';
import type { CSSProperties, KeyboardEvent, PointerEvent, ReactNode } from 'react';
import { Empty } from './shared';
import type { BarMany, BarManyProps } from './shared';
import './everyday.css';

/** The day you are on in the three everyday designs: the one you point at, or else the one you pressed. */
export function usePointer({ at, days }: BarMany) {
  const [pointed, point] = useState<number | null>(null);
  return { on: pointed !== null && pointed < days.length ? pointed : at, point };
}

type Season = { chart: BarMany; on: number; point: (i: number | null) => void };

/** The card with the title and the days at the left, and the whole amount in large type at the right. */
export function EverydayCard({ chart, name, height, children }: { chart: BarMany; name: string; height: number; children: ReactNode }) {
  const { id, props, total, days } = chart;
  return (
    <section className={`bar-many bar-many-everyday bar-many-${name}`} aria-labelledby={id}>
      <div className="bar-many-card">
        <header className="bar-many-top">
          <h3 id={id}>{props.title}</h3>
          {days.length > 0 && (
            <>
              <p className="bar-many-when">{total.when}</p>
              <p className="bar-many-figure" style={{ '--length': total.amount.length } as CSSProperties}>
                {total.amount}
              </p>
            </>
          )}
        </header>
        {days.length ? children : <Empty chart={chart} height={height} />}
      </div>
    </section>
  );
}

/**
 * All days as thin bars, week by week, with the months below. The chart is one slider with a day on every step, so the keys are those
 * of the browser. Pointing is enough to read a day, a press keeps it, and Page up and Page down go a week.
 */
export function Season({ chart, on, point, height, children }: Season & { height: number; children?: ReactNode }) {
  const { days, weeks, best, total, props, choose, setPlot } = chart;
  const last = days.length - 1;

  /** The day whose bar is nearest to the pointer. */
  const near = ({ currentTarget, clientX }: PointerEvent<HTMLElement>) => {
    const distances = [...currentTarget.querySelectorAll('.bar-many-bar')].map((bar) => {
      const { left, width } = bar.getBoundingClientRect();
      return Math.abs(left + width / 2 - clientX);
    });
    return distances.indexOf(Math.min(...distances));
  };
  const keep = (i: number) => {
    point(null);
    choose(Math.max(0, Math.min(last, i)));
  };
  const walk = (event: KeyboardEvent) => {
    const step = { PageUp: 7, PageDown: -7 }[event.key];
    if (!step) return;
    event.preventDefault();
    keep(on + step);
  };

  const months = days.flatMap(({ startsMonth, month }, i) => (startsMonth ? [{ month, i, week: weeks.findIndex((week) => i <= week.last) }] : []));
  return (
    <div className="bar-many-season" style={{ '--days': days.length, '--gaps': weeks.length - 1, '--height': `${height}px` } as CSSProperties} dir="ltr">
      {children}
      <div
        ref={setPlot}
        className="bar-many-bars"
        onPointerMove={(event) => (event.pointerType === 'mouse' || event.buttons > 0) && point(near(event))}
        onPointerLeave={() => point(null)}
        onPointerDown={(event) => {
          event.preventDefault();
          event.currentTarget.querySelector('input')!.focus();
          choose(near(event));
        }}
        onPointerUp={(event) => choose(near(event))}
      >
        {weeks.map(({ days: places, first, last }) => (
          <span key={first} className={`bar-many-week${on >= first && on <= last ? ' is-on' : ''}`} style={{ flexGrow: last - first + 1 }}>
            {places.map((i) => {
              if (i === null) return null;
              const { value, size } = days[i]!;
              const state = value === null ? ' is-missing' : size ? '' : ' is-nothing';
              return <span key={i} className={`bar-many-bar${state}${i === on ? ' is-on' : ''}`} style={{ height: `${Number(((size / best) * 100).toFixed(3))}%` }} />;
            })}
          </span>
        ))}
        <input
          type="range"
          min={0}
          max={last}
          value={on}
          aria-label={`${props.title}, ${total.when}`}
          aria-valuetext={days[on]!.spoken}
          onChange={(event) => keep(Number(event.target.value))}
          onKeyDown={walk}
        />
      </div>
      <div className="bar-many-months" aria-hidden="true">
        {months.map(({ month, i, week }, k) =>
          // The first month gives way if the next one begins a few days later
          months[k + 1] && months[k + 1]!.i - i < days.length * 0.1 ? null : (
            <span key={i} style={{ '--day': i, '--week': week } as CSSProperties}>
              {month}
            </span>
          ),
        )}
      </div>
    </div>
  );
}

export type { BarManyProps };
