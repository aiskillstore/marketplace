'use client';

import { useId } from 'react';
import type { CSSProperties } from 'react';
import { Figure, readWeek, round, usePressed } from './shared';
import type { StatVersusProps, Week } from './shared';
import './everyday.css';

/** The card that Soft, Sheet and Two-tone share. `look` is the class name of the design, and its stylesheet does the rest. */
export function EverydayCard({ look, ...props }: StatVersusProps & { look: string }) {
  const week = readWeek(props);
  const heading = useId();
  const { pressed, button } = usePressed({ count: week.count, onPress: (index) => props.onSelect?.(index) });
  const { figure, isWords, note, trend, before, beforeName } = week.about(pressed, true);

  return (
    <section className={`stat-versus-everyday ${look}`} aria-labelledby={heading}>
      <div className="stat-versus-everyday-weeks" aria-live="polite">
        <div className="stat-versus-everyday-now">
          <h3 className="stat-versus-everyday-name" id={heading}>
            {pressed < 0 ? week.label : week.entry(pressed)}
          </h3>
          <Figure className="stat-versus-everyday-figure" parts={figure} isWords={isWords} />
          <p className="stat-versus-everyday-note">
            {trend && <Arrow trend={trend} />}
            {note.text}
          </p>
        </div>
        {before && (
          <div className="stat-versus-everyday-before">
            <p className="stat-versus-everyday-name">{beforeName}</p>
            <Figure className="stat-versus-everyday-amount" parts={before} />
          </div>
        )}
      </div>
      {week.count > 0 && <Days week={week} pressed={pressed} button={button} />}
    </section>
  );
}

type DaysProps = { week: Week; pressed: number; button: ReturnType<typeof usePressed>['button'] };

/** Two bars for every day, both weeks on one scale from zero. */
function Days({ week, pressed, button }: DaysProps) {
  const { count, now, before } = week;
  const amounts = [...now, ...before].map((value) => value ?? 0);
  const [bottom, top] = [Math.min(0, ...amounts), Math.max(0, ...amounts)];
  const heightOf = (value: number) => round((value / (top - bottom || 1)) * 100);
  const hasBefore = before.some((value) => value !== null);
  const names = now.map((_, index) => week.name(index));
  const isWritten = namesWritten(names.map((name) => name.length));

  const bar = (value: number | null | undefined, of: 'now' | 'before') => (
    <span className="stat-versus-everyday-room">
      {value !== null && value !== undefined && (
        <span className="stat-versus-everyday-bar" data-of={of} data-below={value < 0 || undefined} style={{ bottom: `${heightOf(Math.min(value, 0) - bottom)}%`, height: `${heightOf(Math.abs(value))}%` }} />
      )}
    </span>
  );

  return (
    <div className="stat-versus-everyday-body">
      <div className="stat-versus-everyday-days" role="group" aria-label={week.label} data-one={pressed >= 0 || undefined} style={{ '--gap': `${round(Math.min(4, 30 / count))}px` } as CSSProperties}>
        {names.map((name, index) => (
          <button key={index} {...button(index)} className="stat-versus-everyday-day" aria-label={week.spoken(index)}>
            <span className="stat-versus-everyday-pair">
              {hasBefore && bar(before[index], 'before')}
              {bar(now[index], 'now')}
              {bottom < 0 && <span className="stat-versus-everyday-zero" style={{ bottom: `${heightOf(-bottom)}%` }} />}
            </span>
            <span className="stat-versus-everyday-label" data-hidden={!isWritten(index) || undefined} data-first={(!index && !isWritten(1)) || undefined}>
              {isWritten(index) && name}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Which names fit under the bars in a small card: the first, and every second, third … after it. */
function namesWritten(letters: number[]) {
  const widest = 7.6 * Math.max(1, ...letters) + 4;
  const step = Math.ceil((widest * letters.length) / 300);
  return (index: number) => index % step === 0 && (step === 1 || index * 300 < 300 * letters.length - widest * letters.length * 0.12);
}

function Arrow({ trend }: { trend: 'up' | 'down' }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={trend === 'up' ? 'M6 18 18 6M9 6h9v9' : 'M6 6l12 12M18 9v9H9'} />
    </svg>
  );
}
