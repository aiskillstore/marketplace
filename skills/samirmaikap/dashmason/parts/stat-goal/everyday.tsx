'use client';

import { useRef } from 'react';
import type { CSSProperties } from 'react';
import { readGoal, useWidth } from './shared';
import type { GoalProps } from './shared';
import './everyday.css';

/* The room in px that a sign, a date and the round day take in the bar. */
const SIGN = 60;
const LETTER = 10;
const SPACE = 34;
const ROUND = 20;

/** The card that Soft, Sheet and Two-tone share: one thick bar is the whole period, filled by what is in, with today on its place. The stylesheet of the design does the rest. */
export function EverydayGoal({ look, ...props }: GoalProps & { look: 'soft' | 'sheet' | 'two-tone' }) {
  const goal = readGoal(props);
  const { state, share, days, today, isOver, late } = goal;
  const now = isOver ? undefined : days[today - 1];

  const bar = useRef<HTMLDivElement>(null);
  const width = useWidth(bar, 480);
  const isStacked = look === 'two-tone';
  const passed = today / days.length;
  const middle = (today - 0.5) / days.length;

  // A sign or a date only stands where it has room
  const hasMoneySign = (goal.symbol?.length ?? 1) < 3 && Math.min(share * width, now && !isStacked ? middle * width - ROUND : width) > SIGN;
  const date = now ? now.shortDate : isOver ? goal.lastDay : '';
  const isDateInside = passed * width > date.length * LETTER + SPACE;
  const hasClock = passed * width > date.length * LETTER + SPACE + SIGN - 18;
  const isEndShown = !isOver && (1 - passed) * width > (goal.lastDay.length + (isDateInside ? 0 : date.length + 1)) * LETTER + SPACE;

  const isAlert = state === 'behind' || state === 'missed' || state === 'error';
  const summary = [[goal.figure, goal.goal].filter(Boolean).join(' '), goal.goal && now ? now.summary : goal.note].filter(Boolean).join('. ');

  return (
    <section className={`stat-goal-everyday stat-goal-${look}`} aria-label={goal.label} data-state={state}>
      <div className="stat-goal-card" style={{ '--money': percent(share), '--today': percent(middle), '--passed': percent(passed), '--length': goal.figure.length } as CSSProperties}>
        <div className="stat-goal-name">
          <Sign name={state === 'error' ? 'alert' : 'goal'} />
          <p>{goal.label}</p>
        </div>
        <div className="stat-goal-figure">
          <p data-number={goal.isNumber} role={state === 'error' ? 'alert' : undefined}>
            {goal.figure}
          </p>
          {goal.goal && <p className="stat-goal-goal">{goal.goal}</p>}
        </div>
        <div className="stat-goal-bar" ref={bar} role="img" aria-label={summary}>
          <div className="stat-goal-money">
            {late > 0 && <div className="stat-goal-gap" />}
            {share > 0 && <div className="stat-goal-in">{hasMoneySign && (share === 1 || !goal.symbol ? <Sign name={share === 1 ? 'tick' : 'count'} /> : <b>{goal.symbol}</b>)}</div>}
            {isStacked && share < 1 && !(late > 0 && today === days.length) && <div className="stat-goal-rest" />}
          </div>
          {isStacked ? (
            <div className="stat-goal-time">
              {today > 0 && (
                <div className="stat-goal-passed">
                  {hasClock && <Sign name="clock" />}
                  {isDateInside && <span>{date}</span>}
                </div>
              )}
              {!isOver && today < days.length && (
                <div className="stat-goal-rest">
                  {!isDateInside && <span>{date}</span>}
                  {isEndShown && <span className="stat-goal-end">{goal.lastDay}</span>}
                </div>
              )}
            </div>
          ) : (
            now && (
              <div className="stat-goal-today">
                <b>{now.number}</b>
                <span>{goal.month}</span>
              </div>
            )
          )}
        </div>
        {!isStacked && (
          <div className="stat-goal-ends" aria-hidden="true">
            <span>{goal.firstDay}</span>
            <span>{goal.lastDay}</span>
          </div>
        )}
        {goal.note && (
          <div className="stat-goal-note">
            {goal.verdict && <Sign name={isAlert ? 'alert' : 'tick'} />}
            <p>
              {goal.verdict && <strong>{goal.verdict}</strong>} <span>{goal.note}</span>
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

/** Nothing ends 3 px before the bar, so the block after it begins right at the edge. */
const percent = (part: number) => (part > 0 ? `${Math.round(part * 1e4) / 100}%` : '-3px');

const SIGNS = {
  goal: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8M11.9 12h.2',
  count: 'M4 20h16M7 16v-4M12 16V7M17 16v-6',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M12 7.5V12l3 2',
  tick: 'M5 12.5l4.5 4.5L19 7.5',
  alert: 'M12 5v8M11.4 18a.6.6 0 1 0 1.2 0a.6.6 0 1 0-1.2 0',
};

function Sign({ name }: { name: keyof typeof SIGNS }) {
  return (
    <svg className={`stat-goal-sign stat-goal-sign-${name}`} viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={SIGNS[name]} />
    </svg>
  );
}
