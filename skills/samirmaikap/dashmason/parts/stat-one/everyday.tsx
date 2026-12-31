'use client';

import { useId } from 'react';
import type { CSSProperties } from 'react';
import { Figure, readDay, round, usePressed } from './shared';
import type { Day, StatOneProps } from './shared';
import './everyday.css';

/** The card that Soft, Sheet and Two-tone share. `look` is the class name of the design, and its stylesheet does the rest. */
export function EverydayCard({ look, ...props }: StatOneProps & { look: string }) {
  const day = readDay(props);
  const { totals, now, before } = day;
  const heading = useId();
  const last = Math.max(0, totals.length - 1);
  const { pressed, button } = usePressed({ count: totals.length, rest: last, onPress: (index) => props.onSelect?.(index) });

  const isBack = pressed < last;
  const shown = totals[pressed] ?? 0;
  const top = Math.max(now, before ?? 0, ...totals) || 1;
  const heightOf = (value: number) => round((Math.max(value, 0) / top) * 100);
  const goal = before === null ? undefined : heightOf(before);

  return (
    <section className={`stat-one-everyday ${look}`} aria-labelledby={heading}>
      <div className="stat-one-everyday-head">
        <div className="stat-one-everyday-title">
          {day.icon && (
            <span className="stat-one-everyday-icon" aria-hidden="true">
              {day.icon}
            </span>
          )}
          <h3 className="stat-one-everyday-name" id={heading}>
            {isBack ? day.by(pressed) : day.label}
          </h3>
        </div>
        <div aria-live="polite">
          <Figure className="stat-one-everyday-figure" parts={isBack ? day.parts(shown) : day.figure} isWords={!day.isKnown} />
          <p className="stat-one-everyday-note">
            {day.isOver && !isBack && <Rise />}
            {isBack ? day.share(shown) : day.note}
          </p>
        </div>
      </div>
      <div className="stat-one-everyday-body" style={{ '--gap': `${round(Math.min(6, 60 / Math.max(1, totals.length)))}px` } as CSSProperties}>
        <div className="stat-one-everyday-plot" role="group" aria-label={day.label}>
          {totals.map((total, index) => (
            <button key={index} {...button(index)} className="stat-one-everyday-time" aria-label={`${day.by(index)}, ${day.write(total)}`}>
              <span className="stat-one-everyday-bar" style={{ height: `${heightOf(total)}%` }} />
            </button>
          ))}
          {goal !== undefined && (
            <p className="stat-one-everyday-goal" data-side={goal > 80 ? 'below' : 'above'} style={{ bottom: `${goal}%` }}>
              <span>{day.goal}</span>
            </p>
          )}
        </div>
        <Times day={day} pressed={pressed} />
      </div>
    </section>
  );
}

/** The times under the bars: the last one, and as many before it as fit into a small card. */
function Times({ day, pressed }: { day: Day; pressed: number }) {
  const texts = day.totals.map((_, index) => day.time(index));
  const width = 7 * Math.max(1, ...texts.map((text) => text.length)) + 5;
  const step = texts.length * width <= 284 ? 1 : Math.ceil(texts.length / Math.max(1, Math.floor(284 / (width * 1.4))));

  return (
    <div className="stat-one-everyday-times" aria-hidden="true">
      {texts.map((text, index) => {
        const isWritten = (texts.length - 1 - index) % step === 0;
        // Under thin bars a time is wider than its bar. The first and the last one stay inside the drawing
        const edge = step === 1 ? undefined : index === 0 ? 'start' : index === texts.length - 1 ? 'end' : undefined;
        return (
          <span key={index} data-on={index === pressed || undefined} data-edge={edge}>
            {isWritten && text}
          </span>
        );
      })}
    </div>
  );
}

function Rise() {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 18 18 6M9 6h9v9" />
    </svg>
  );
}
