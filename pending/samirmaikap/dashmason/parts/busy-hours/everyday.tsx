'use client';

import { useState } from 'react';
import type { CSSProperties, KeyboardEvent, PointerEvent, ReactNode } from 'react';
import type { Hour } from './data';
import { clamp, fix } from './drawing';
import { Sample, useBusyHours } from './shared';
import type { BusyHours, BusyHoursProps } from './shared';
import './everyday.css';

/** The week of Soft, Sheet and Two-tone. Pointing at an hour shows it, and a press keeps it. */
export function useWeek(props: BusyHoursProps) {
  const chart = useBusyHours(props);
  const [pointed, point] = useState<Pick<Hour, 'day' | 'hour'> | null>(null);
  const kept = chart.chosen;
  return { ...chart, kept, point, chosen: (pointed && kept && chart.week.days[pointed.day]?.hours[pointed.hour]) ?? kept };
}

export type EverydayWeek = ReturnType<typeof useWeek>;

/** How much room a design leaves beside its hours, in a wide card and in a narrow one. */
export type Sides = { name: number; left: number; right: number };

type PanelProps = {
  chart: EverydayWeek;
  className: string;
  /** Between the head and the week. */
  top?: ReactNode;
  children: ReactNode;
};

/** The card: the title, the scale from none to the most, and below them the week. */
export function Panel({ chart, className, top, children }: PanelProps) {
  const { week, setCard, chosen } = chart;
  const [none, most] = week.ends;
  return (
    <section ref={setCard} {...chart.hands} className={`busy-hours busy-hours-everyday ${className}`} aria-label={week.title}>
      <div className="busy-hours-panel">
        <header className="busy-hours-head">
          <div>
            <h3 className="busy-hours-title">{week.title}</h3>
            <p className="busy-hours-about">{week.about}</p>
          </div>
          {chosen && (
            <div className="busy-hours-scale" aria-hidden="true">
              {none}
              <span>
                {[0, 0.25, 0.5, 0.75, 1].map((part) => (
                  <Tile key={part} part={part} />
                ))}
              </span>
              {most}
            </div>
          )}
        </header>
        {chosen ? top : <p className="busy-hours-empty">{week.empty}</p>}
        {children}
      </div>
      <Sample />
    </section>
  );
}

/** One hour. The more, the deeper its colour, and an hour with nothing is empty. */
const Tile = ({ part, className = '' }: { part: number; className?: string }) => (
  <i className={`busy-hours-tile${part ? '' : ' is-none'}${className}`} style={{ '--part': fix(part) } as CSSProperties} />
);

type GridProps = {
  chart: EverydayWeek;
  sides: Sides;
};

/** The week: a row for each day, and one slider over all of it. Every step of the slider is an hour. */
export function Grid({ chart, sides }: GridProps) {
  const { week, chosen, kept, pick, point, wide } = chart;
  const { days, best, clock } = week;

  const hourAt = ({ currentTarget, clientX, clientY }: PointerEvent<HTMLElement>) => {
    const rows = [...currentTarget.querySelectorAll('.busy-hours-row')].map((row) => row.getBoundingClientRect());
    const day = Math.max(0, rows.filter(({ top }) => clientY > top - 4).length - 1);
    const { left, width } = currentTarget.querySelector('.busy-hours-tiles')!.getBoundingClientRect();
    const hour = Math.floor(((clientX - left) / width) * 24);
    // On the name of a day the hour stays
    return { day, hour: clientX < left - 2 ? kept!.hour : clamp(hour, 0, 23) };
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (!kept) return;
    const { day, hour } = kept;
    const to = { ArrowUp: { day: Math.max(0, day - 1), hour }, ArrowDown: { day: Math.min(days.length - 1, day + 1), hour }, Home: { day, hour: 0 }, End: { day, hour: 23 }, Escape: null }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    pick(to);
  };

  const tile = tileWidth(chart, sides);
  // Where the name of an hour stands: under its column, and never over the end of the ruler
  const placeOf = (hour: number) => {
    const half = wide(clock.names[hour]!, 14) / 2;
    return { half, at: clamp((hour + 0.5) * tile, half, 24 * tile - half) };
  };
  const mine = chosen && placeOf(chosen.hour);
  const ruler = [0, 6, 12, 18].filter((hour) => !mine || Math.abs(placeOf(hour).at - mine.at) >= placeOf(hour).half + mine.half + 4);
  const ticks = chosen ? [...ruler, chosen.hour] : ruler;

  return (
    <div className="busy-hours-grid" dir="ltr" style={{ '--name': `${sides.name}px`, '--left': `${sides.left}px`, '--right': `${sides.right}px` } as CSSProperties}>
      <div
        className="busy-hours-week"
        onPointerMove={(event) => kept && (event.pointerType === 'mouse' || event.buttons > 0) && point(hourAt(event))}
        onPointerDown={(event) => {
          if (!kept) return;
          event.preventDefault();
          event.currentTarget.querySelector('input')?.focus({ preventScroll: true });
          pick(hourAt(event));
        }}
        onPointerLeave={() => point(null)}
      >
        {days.map(({ name, hours }, day) => (
          <div key={day} aria-hidden="true" className={`busy-hours-row${day === chosen?.day ? ' is-chosen' : ''}`}>
            <span className="busy-hours-day">{name}</span>
            <span className="busy-hours-tiles">
              {hours.map((entry) => (
                <Tile key={entry.hour} part={entry.part} className={`${entry === chosen ? ' is-chosen' : ''}${entry.hour === chosen?.hour ? ' is-in-column' : ''}`} />
              ))}
            </span>
          </div>
        ))}
        {best && kept && (
          <input
            type="range"
            min={0}
            max={days.length * 24 - 1}
            value={kept.day * 24 + kept.hour}
            aria-label={week.fullTitle}
            aria-valuetext={kept.spoken}
            onKeyDown={onKeyDown}
            onChange={({ target }) => pick({ day: Math.floor(Number(target.value) / 24), hour: Number(target.value) % 24 })}
          />
        )}
      </div>
      <div className="busy-hours-ruler" aria-hidden="true">
        {ticks.map((hour) => {
          const name = clock.names[hour]!;
          const isChosen = hour === chosen?.hour;
          return (
            <span key={hour} className={isChosen ? 'is-chosen' : undefined} style={{ '--at': fix((hour + 0.5) / 24), '--half': `${fix(placeOf(hour).half)}px` } as CSSProperties}>
              {name}
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** A card is narrow up to 480 px, like in the style sheet. */
export const isNarrow = ({ width }: BusyHours) => width <= 480;

/** The width of one hour. */
export const tileWidth = (chart: BusyHours, { name, left, right }: Sides) => (chart.width - 2 * (isNarrow(chart) ? 14 : 24) - name - left - right) / 24;

/** Names of days longer than 'Wed' need more room. */
export const nameRoom = ({ week, wide }: BusyHours, least: number, spare: number) => Math.max(least, Math.ceil(Math.max(0, ...week.days.map(({ name }) => wide(name, 15))) + spare));
