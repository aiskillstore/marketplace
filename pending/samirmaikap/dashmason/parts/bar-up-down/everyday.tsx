'use client';

import type { CSSProperties, KeyboardEvent, PointerEvent, ReactNode } from 'react';
import type { Entry } from './data';
import { clamp, shorten } from './drawing';
import { Sample, entryAfter } from './shared';
import type { BarUpDown } from './shared';
import './everyday.css';

const icons = { won: 'M6 18L18 6M9 6h9v9', lost: 'M6 6l12 12M18 9v9H9', none: 'M6 12h12' };

export const Icon = ({ name }: { name: keyof typeof icons }) => (
  <span className="bar-up-down-icon" aria-hidden="true">
    <svg viewBox="0 0 24 24">
      <path d={icons[name]} />
    </svg>
  </span>
);

export const sideOf = ({ value }: Entry) => (value > 0 ? 'won' : value < 0 ? 'lost' : 'none');

/** The card of Soft, Sheet and Two-tone: the words above, and the drawing below. */
export function Panel({ chart, className, children }: { chart: BarUpDown; className: string; children: ReactNode }) {
  const { entries, chosen, wide, props, empty } = chart;
  const entry = entries[chosen];
  // The figure gets smaller when it has no room, measured with the longest one, so that no press changes its size
  const length = Math.max(1, ...entries.map(({ amount }) => wide(amount.exact, 1)));

  return (
    <section ref={chart.setCard} className={`bar-up-down bar-up-down-everyday ${className}`} aria-label={props.title}>
      <div className="bar-up-down-panel">
        <header className="bar-up-down-head" style={{ '--length': length } as CSSProperties}>
          <h3 className="bar-up-down-title">{props.title}</h3>
          <p className="bar-up-down-figure">{entry?.amount.exact ?? empty}</p>
          <p className="bar-up-down-line">{entry?.when}</p>
        </header>
        {children}
      </div>
      <Sample />
    </section>
  );
}

/** The box around the entries, and what each of them listens to. Pointing at one chooses it, and so do the arrow keys. */
export function useEntries(chart: BarUpDown) {
  const { entries, chosen, home, pick, props } = chart;
  const box = {
    role: 'group',
    dir: 'ltr',
    'aria-label': props.title,
    onPointerLeave: ({ currentTarget }: PointerEvent<HTMLElement>) => {
      // The one that has the keys is read again
      const focused = [...currentTarget.querySelectorAll('button')].findIndex((button) => button === document.activeElement);
      pick(focused < 0 ? null : focused);
    },
  } as const;
  const entryProps = (i: number) => ({
    type: 'button' as const,
    'aria-label': entries[i]!.spoken,
    tabIndex: i === home ? 0 : -1,
    onPointerEnter: () => pick(i),
    onFocus: () => pick(i),
    onBlur: () => pick(null),
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      const to = entryAfter(event.key, i, entries.length);
      if (to === undefined) return;
      event.preventDefault();
      event.currentTarget.parentElement!.querySelectorAll('button')[to]!.focus();
    },
  });
  const classOf = (i: number) => `bar-up-down-entry is-${sideOf(entries[i]!)}${i === chosen ? ' is-chosen' : ''}`;
  return { box, entryProps, classOf };
}

type ColumnsProps = {
  chart: BarUpDown;
  /** Soft: a round icon stands on zero, and the names stand below. Two-tone: the names stand on zero, as long as they fit. */
  isSoft?: boolean;
};

/** One column for each entry. What was won stands on zero, what was lost hangs from it. */
export function Columns({ chart, isSoft }: ColumnsProps) {
  const { entries, best, worst, chosen, width, wide, props, hasDates } = chart;
  const { box, entryProps, classOf } = useEntries(chart);
  if (!entries.length) return <div className="bar-up-down-columns" style={{ height: props.height ?? 200 }} />;

  const count = entries.length;
  const isNarrow = width <= 480;
  const pitch = (width - (isNarrow ? 32 : 48)) / count;
  const gap = count > 14 ? 2 : isNarrow ? 4 : 6;
  const all = best + worst || 1;

  // All names whole, or their first letters, or only as many as fit
  const size = isNarrow ? 14 : isSoft ? 14.5 : 14;
  const room = pitch - gap - (isSoft ? 0 : 6);
  const fit = (names: string[], space: number) => names.every((name) => wide(name, size) <= space);
  const whole = entries.map(({ name }) => (hasDates ? name : shorten(name, Math.max(30, room), (text) => wide(text, size))));
  const letters = entries.map(({ letter }) => letter);
  const names = fit(whole, room) || !hasDates || !fit(letters, room) ? whole : letters;
  const isOnZero = !isSoft && fit(names, room);
  const step = Math.max(1, Math.ceil((Math.max(...names.map((name) => wide(name, size))) + 4) / pitch));
  const isNamed = (i: number) => i === chosen || (Math.abs(i - chosen) >= step && (count - 1 - i) % step === 0);

  const zero = isSoft ? clamp(pitch - gap - (isNarrow ? 2 : 8), 4, 40) : isOnZero ? (isNarrow ? 30 : 34) : 8;
  const style = { '--best': best / all, '--worst': worst / all, '--count': count, '--gap': `${gap}px`, '--zero': `${zero}px`, '--tall': props.height && `${Math.max(80, props.height - zero - 40)}px` };

  return (
    <div className="bar-up-down-columns" {...box} style={style as CSSProperties}>
      {entries.map((entry, i) => (
        <button key={i} {...entryProps(i)} className={classOf(i)} style={{ '--part': Math.abs(entry.value) / all } as CSSProperties}>
          <span className="bar-up-down-track">
            <span className="bar-up-down-bar" />
            <span className="bar-up-down-zero">{isSoft ? zero >= 18 && entry.hasNumber && <Icon name={sideOf(entry)} /> : isOnZero && <span className="bar-up-down-name">{names[i]}</span>}</span>
          </span>
          {!isOnZero && <span className="bar-up-down-name">{isNamed(i) ? names[i] : '\u00a0'}</span>}
        </button>
      ))}
    </div>
  );
}
