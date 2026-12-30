'use client';

import type { CSSProperties, ReactNode } from 'react';
import { readingOf } from './data';
import { shorten } from './drawing';
import { Sample, dayAfter } from './shared';
import type { BarGoal } from './shared';
import './everyday.css';

const icons = {
  tick: 'M5 12.5l4.500 4.500L19 7.500',
  down: 'M6 9l6 6 6-6',
  goal: 'M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0M8.500 12a3.500 3.500 0 1 0 7 0a3.500 3.500 0 1 0-7 0',
};

export const Icon = ({ name }: { name: keyof typeof icons }) => (
  <span className="bar-goal-icon" aria-hidden="true">
    <svg viewBox="0 0 24 24">
      <path d={icons[name]} />
    </svg>
  </span>
);

type PanelProps = {
  chart: BarGoal;
  className: string;
  /** The goal in the upper right corner, with its amount as long as it has room. */
  aim: (amount: string) => ReactNode;
  children: ReactNode;
};

/** The card of Soft, Sheet and Two-tone: the words above, the goal beside them, and the drawing below. */
export function Panel({ chart, className, aim, children }: PanelProps) {
  const { days, rest, picked, goal, width, wide, props } = chart;
  const { title, shortTitle, figure, line } = picked === null ? rest : readingOf(days[picked]!);
  const figures = [rest.figure, ...days.map(({ amount }) => amount.exact)];
  // The figure gets smaller when it has no room beside the goal, measured with the longest one. Before it gets too small, the goal is written short
  const length = Math.max(...figures.map((text) => wide(text, 1)));
  const aimWidth = (amount: string) => wide(goal.label, 16) + wide(amount, 18);
  // What the paddings and the space between leave
  const free = width - (width > 480 ? 126 : 88);
  const amount = free - aimWidth(goal.round) < 18 * length ? goal.brief : goal.round;
  const room = { '--length': length, '--aim': `${days.length ? aimWidth(amount) : 0}px` };

  return (
    <section ref={chart.setCard} className={`bar-goal bar-goal-everyday ${className}`} aria-label={props.title}>
      <div className="bar-goal-panel">
        <header className="bar-goal-head" style={room as CSSProperties}>
          <div>
            <h3 className="bar-goal-title">{wide(title, 18) > free - aimWidth(amount) ? shortTitle : title}</h3>
            <p className="bar-goal-figure">{figure}</p>
            <p className="bar-goal-line">{line}</p>
          </div>
          {days.length > 0 && <div className="bar-goal-aim">{aim(amount)}</div>}
        </header>
        {children}
      </div>
      <Sample />
    </section>
  );
}

type ColumnsProps = {
  chart: BarGoal;
  /** What stands in the foot of a column. */
  foot?: (isMade: boolean) => ReactNode;
  /** The columns touch, and the day you are on comes forward. */
  isSheet?: boolean;
};

/** One column for each day, from zero. The goal stands at the same height in all of them. */
export function Columns({ chart, foot, isSheet }: ColumnsProps) {
  const { days, goal, width, wide, picked, pick, stop, now, props, hasDates } = chart;
  if (!days.length) return <div className="bar-goal-columns" style={{ height: props.height ?? 200 }} />;

  const count = days.length;
  const isNarrow = width <= 480;
  const gap = isSheet ? 0 : count > 14 ? 2 : isNarrow ? 5 : 8;
  const pitch = (width - (isNarrow ? 32 : 48) + gap) / count;
  const best = Math.max(goal.value, ...days.map(({ value }) => value)) || 1;
  const front = picked ?? now;

  // How far each day is from the goal, in the longest writing that fits over a column
  const smallestLift = isNarrow ? 5 : 7;
  const length = (['round', 'brief'] as const).find((one) => days.every((day) => wide(day.gap[one], 14) <= pitch - (isSheet ? 2 * smallestLift : 4)));
  // Names of dates: only as many as fit. Names of things are cut short
  const names = days.map(({ name }) => (hasDates ? name : shorten(name, Math.max(30, pitch - gap - 2), (text) => wide(text, 15))));
  const step = Math.max(1, Math.ceil((Math.max(...names.map((name) => wide(name, 15))) + 2) / pitch));
  const isNamed = (i: number) => i === front || (Math.abs(i - front) >= step && (count - 1 - i) % step === 0);

  const air = isSheet ? Math.min(isNarrow ? 6 : 13, pitch * 0.2) : 0;
  const lift = Math.max(smallestLift, (wide(names[front]!, 15) + 10 - pitch) / 2);
  const style = { '--goal': goal.value / best, '--count': count, '--gap': `${gap}px`, '--air': `${air}px`, '--lift': `${lift}px`, '--tall': props.height && `${Math.max(80, props.height - (length ? 56 : 32))}px` };

  return (
    <div
      className="bar-goal-columns"
      role="group"
      dir="ltr"
      aria-label={`${props.title}, ${goal.label} ${goal.round}`}
      data-amounts={length}
      data-slim={pitch - gap - 2 * air < 26 || undefined}
      style={style as CSSProperties}
      onPointerLeave={({ currentTarget }) => {
        // The day that has the keys is read again
        const focused = [...currentTarget.querySelectorAll('button')].findIndex((button) => button === document.activeElement);
        pick(focused < 0 ? null : focused);
      }}
    >
      {days.map(({ isMade, hasNumber, value, gap: far, spoken }, i) => (
        <button
          key={i}
          type="button"
          className={['bar-goal-day', !hasNumber ? 'is-empty' : isMade ? 'is-made' : 'is-low', !value && 'is-zero', i === picked && 'is-picked', i === front && 'is-front'].filter(Boolean).join(' ')}
          style={{ '--day': value / best } as CSSProperties}
          aria-label={spoken}
          tabIndex={i === stop ? 0 : -1}
          onPointerEnter={() => pick(i)}
          onFocus={() => pick(i)}
          onBlur={() => pick(null)}
          onKeyDown={(event) => {
            const to = dayAfter(event.key, i, count);
            if (to === undefined) return;
            event.preventDefault();
            event.currentTarget.parentElement!.querySelectorAll('button')[to]!.focus();
          }}
        >
          <span className="bar-goal-track">
            <span className="bar-goal-level" />
            <span className="bar-goal-bar" />
            <span className="bar-goal-rest" />
            {hasNumber && foot?.(isMade)}
            {length && <b className="bar-goal-gap">{far[length]}</b>}
          </span>
          <span className="bar-goal-name">{isNamed(i) ? names[i] : '\u00a0'}</span>
        </button>
      ))}
    </div>
  );
}
