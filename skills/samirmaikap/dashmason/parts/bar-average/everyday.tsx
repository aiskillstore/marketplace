'use client';

import type { KeyboardEvent, PointerEvent, ReactNode } from 'react';
import type { Entry } from './data';
import { fix, shorten } from './drawing';
import type { Spot } from './drawing';
import { Sample, dayLine, entryAfter, linesOf, vars, widest } from './shared';
import type { BarAverage } from './shared';
import './everyday.css';

const icons = { up: 'M6 18L18 6M9 6h9v9', down: 'M6 6l12 12M18 9v9H9', level: 'M6 12h12' };

export const Icon = ({ name }: { name: keyof typeof icons }) => (
  <span className="bar-average-icon" aria-hidden="true">
    <svg viewBox="0 0 24 24">
      <path d={icons[name]} />
    </svg>
  </span>
);

/** Up to this width the words are smaller, and the space around them too. */
export const isNarrow = (width: number) => width <= 480;
/** What stays free at both sides of the card together. */
export const sidesOf = (width: number) => (isNarrow(width) ? 32 : 48);

type PanelProps = {
  chart: BarAverage;
  className: string;
  /** Two-tone writes the distance in its own piece, so under the figure stands only the day. */
  hasOnlyDay?: boolean;
  /** What stands at the right of the figure, and how much room it needs. */
  aside?: ReactNode;
  asideWidth?: number;
  children: ReactNode;
};

/** The card of Soft, Sheet and Two-tone: the words above, and the drawing below. */
export function Panel({ chart, className, hasOnlyDay, aside, asideWidth = 0, children }: PanelProps) {
  const { entries, chosen, width, props, empty } = chart;
  const entry = entries[chosen];
  const room = width - sidesOf(width) - asideWidth;
  const text = linesOf(chart, 15, room);
  const lines = hasOnlyDay ? [dayLine(chart, 15, room)] : text.lines;
  // The figure gets smaller when it has no room, measured with the longest one, so that no press changes its size
  const size = Math.min(isNarrow(width) ? 29 : 34, room / Math.max(1, widest(chart, 1, ({ amount }) => amount.exact)));

  return (
    <section ref={chart.setCard} className={`bar-average bar-average-everyday ${className}`} aria-label={props.title}>
      <div className="bar-average-panel">
        <header className="bar-average-words">
          <div>
            <h3 className="bar-average-title" style={{ maxWidth: fix(room) }}>
              {props.title}
            </h3>
            <p className="bar-average-figure" style={{ fontSize: fix(size) }}>
              {entry?.amount.exact ?? empty}
            </p>
            {lines.map((line, i) => (
              <p key={i} className="bar-average-line">
                {line}
              </p>
            ))}
          </div>
          {entry && aside}
        </header>
        {children}
      </div>
      <Sample />
    </section>
  );
}

/** The box around the days, and what each of them listens to. Pointing at one chooses it, and so do the arrow keys. */
export function useDays(chart: BarAverage) {
  const { entries, chosen, pick, props } = chart;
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
  const dayProps = (i: number) => ({
    type: 'button' as const,
    className: `bar-average-column ${entries[i]!.isOver ? 'is-over' : 'is-under'}${i === chosen ? ' is-chosen' : ''}${entries[i]!.hasNumber ? '' : ' is-none'}`,
    'aria-label': entries[i]!.spoken,
    tabIndex: i === chosen ? 0 : -1,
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
  return { box, dayProps };
}

/** Each day and its average as a share of the highest one, for the CSS. */
export const sharesOf = ({ value, average }: Entry, top: number) => vars({ '--value': value / (top || 1), '--average': average / (top || 1) });

/** The average as one smooth line through the middle of every day, with a dot at the chosen one. `isDown`: the days stand under each other. */
export function AverageLine({ chart: { entries, top, chosen }, isDown }: { chart: BarAverage; isDown?: boolean }) {
  const count = entries.length;
  const shares = entries.map(({ average }) => average / (top || 1));
  const middle = shares.map((share, i): Spot => [i + 0.5, isDown ? share : 1 - share]);
  const spots: Spot[] = [[0.1, middle[0]![1]], ...middle, [count - 0.1, middle.at(-1)![1]]];
  const at = (i: number) => spots[Math.max(0, Math.min(spots.length - 1, i))]!;
  const write = ([along, across]: Spot) => (isDown ? `${fix4(across)} ${fix4(along)}` : `${fix4(along)} ${fix4(across)}`);
  const curves = spots.slice(1).map((to, i) => {
    const [before, from, after] = [at(i - 1), at(i), at(i + 2)];
    const out: Spot = [from[0] + (to[0] - before[0]) / 6, from[1] + (to[1] - before[1]) / 6];
    const back: Spot = [to[0] - (after[0] - from[0]) / 6, to[1] - (after[1] - from[1]) / 6];
    return `C${[out, back, to].map(write).join(' ')}`;
  });
  const d = `M${write(spots[0]!)}${curves.join('')}`;
  const place = (chosen + 0.5) / count;
  return (
    <div className="bar-average-path" aria-hidden="true">
      <svg viewBox={isDown ? `0 0 1 ${count}` : `0 0 ${count} 1`} preserveAspectRatio="none">
        <path className="bar-average-halo" d={d} />
        <path d={d} />
      </svg>
      <span className="bar-average-dot" style={{ left: percent(isDown ? shares[chosen]! : place), top: percent(isDown ? place : 1 - shares[chosen]!) }} />
    </div>
  );
}
/** The line is drawn in shares, so it needs more decimals than pixels do. */
const fix4 = (value: number) => Number(value.toFixed(4));
const percent = (share: number) => `${fix(100 * share)}%`;

/** The names under the columns: weekday and date, or the weekday, or its first letter, or only as many as have room. */
export function namesOf({ entries, chosen, wide, hasDates }: BarAverage, pitch: number, room: number, size: number) {
  const fits = (names: string[]) => names.every((name) => wide(name, size) <= room);
  const full = entries.map(({ name, number }) => `${name} ${number}`.trim());
  // Of a date the weekday says more, of 'Week 48' the number
  const short = entries.map(({ name, number }) => (hasDates ? name : number || shorten(name, Math.max(38, room), (text) => wide(text, size))));
  const letters = entries.map(({ letter }) => letter);
  const names = fits(full) ? full : fits(short) || !hasDates || !fits(letters) ? short : letters;
  const step = Math.max(1, Math.ceil((Math.max(...names.map((name) => wide(name, size))) + 4) / pitch));
  return names.map((name, i) => (i === chosen || (Math.abs(i - chosen) >= step && (entries.length - 1 - i) % step === 0) ? name : '\u00a0'));
}

/** How the days stand side by side: the space between them, and how high the highest one is. */
export function columnsOf({ entries, width, props }: BarAverage, isAiry: boolean, below: number) {
  const count = entries.length;
  const narrow = isNarrow(width);
  const usual = (narrow ? 4 : 6) + Number(isAiry) * (narrow ? 1 : 2);
  const gap = count > 14 ? 2 : count > 7 ? Math.min(4, usual) : usual;
  const inner = width - sidesOf(width);
  const pitch = (inner + gap) / count;
  const tall = props.height ? Math.max(80, props.height - below) : narrow ? 190 : 220;
  return { pitch, room: pitch - gap, style: vars({ '--count': count, '--gap': `${gap}px`, '--tall': `${tall}px`, '--round': `${Math.min(isAiry ? 20 : 14, (pitch - gap) * 0.42)}px` }) };
}

/** Holds the place where there is nothing to draw. */
export const Nothing = ({ chart }: { chart: BarAverage }) => <div role="note" aria-label={chart.empty} style={{ height: chart.props.height ?? 200 }} />;
