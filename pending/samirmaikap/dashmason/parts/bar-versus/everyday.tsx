'use client';

import type { CSSProperties, KeyboardEvent, ReactNode } from 'react';
import { nameRow, widest } from './drawing';
import { Card, Change, Empty, Steady, roomFor, stepOf, useBarVersus } from './shared';
import type { BarVersus, BarVersusProps } from './shared';
import './everyday.css';

/** The space between two bars, and the free room above the best one. */
const gap = 8;
const headroom = 1.06;

type LookProps = {
  chart: BarVersus;
  className: string;
  /** Two-tone writes both amounts into blocks of colour, the others have one large figure. */
  hasBlocks?: boolean;
  /** How much wider the lit bar is at each side. */
  lift?: number;
};

export const useEveryday = (props: BarVersusProps) => useBarVersus(props);

/** The frame of Soft, Sheet and Two-tone: both amounts, what the colours mean, and a pair of bars for each day. */
export function Everyday({ chart, className, hasBlocks, lift = 0 }: LookProps) {
  const { bars, picked, total, names, props } = chart;
  const reading = (picked === null ? undefined : bars[picked]) ?? total;
  const all = [total, ...bars];
  const amount = (text: string, textOf: (one: typeof total) => string): ReactNode => <b style={{ minWidth: hasBlocks ? undefined : roomFor(chart, textOf, 15) }}>{text}</b>;
  const length = Math.max(...all.flatMap(({ amount, amountBefore }) => [amount.length, amountBefore.length]));
  return (
    <Card chart={chart} className={`versus-everyday ${className}`}>
      <header className="versus-top-row">
        <div>
          <h3 className="versus-title">{props.title}</h3>
          <Steady className="versus-when" texts={all.map(({ when }) => when)}>
            {reading.when}
          </Steady>
        </div>
        <div className="versus-sum">
          {!hasBlocks && (
            <Steady className="versus-figure" texts={all.map(({ amount }) => amount)}>
              {reading.amount}
            </Steady>
          )}
          <Change chart={chart} reading={reading} hasArrow />
        </div>
      </header>
      {bars.length > 0 && (
        <ul className="versus-key" role="list" style={{ '--length': length } as CSSProperties}>
          <li className="is-before">
            <span>{names.before}</span> {amount(reading.amountBefore, ({ amountBefore }) => amountBefore)}
          </li>
          <li className="is-now">
            <span>{names.now}</span> {hasBlocks && amount(reading.amount, ({ amount }) => amount)}
          </li>
        </ul>
      )}
      <Columns chart={chart} lift={lift} />
    </Card>
  );
}

function Columns({ chart, lift }: { chart: BarVersus; lift: number }) {
  const { bars, best, rest, at, picked, pick, width, props, total, setPlot, hasDates } = chart;
  const count = bars.length;
  if (!count)
    return (
      <div className="versus-columns" style={{ height: props.height }}>
        <Empty chart={chart} height="100%" />
      </div>
    );

  const pitch = width / count;
  const names = bars.map(({ name }) => name);
  const centerOf = (i: number) => (i + 0.5) * pitch;
  const row = nameRow({ names, centers: names.map((_, i) => centerOf(i)), size: 15, width, hasDates, rest, chosen: at, reach: lift && pitch / 2 + lift });
  const isTight = !row.isCut && widest(names, 15) > pitch - gap;
  // The change of each day stands under its name: with a decimal where there is room, without one, or not at all
  const steps = [14, 13].findIndex((size, k) => widest(bars.map(({ steps }) => steps[k]!), size) <= pitch + (lift ? -1 - 2 * lift : 2));

  const button = (i: number) => ({
    type: 'button' as const,
    'aria-label': bars[i]!.spoken,
    tabIndex: i === at ? 0 : -1,
    onPointerEnter: () => pick(i),
    onFocus: () => pick(i),
    onBlur: () => pick(null),
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      const to = stepOf(event, i, count);
      if (to === undefined) return;
      event.preventDefault();
      event.currentTarget.parentElement!.querySelectorAll('button')[to]!.focus();
    },
  });

  return (
    <div
      ref={setPlot}
      className="versus-columns"
      role="group"
      dir="ltr"
      aria-label={`${props.title}, ${total.when}`}
      data-tight={isTight || undefined}
      style={{ height: props.height, '--count': count } as CSSProperties}
      onPointerLeave={({ currentTarget }) => {
        // The bar that has the focus is read again
        const focused = [...currentTarget.querySelectorAll('button')].findIndex((one) => one === document.activeElement);
        pick(focused < 0 ? null : focused);
      }}
    >
      {bars.map(({ name, value, valueBefore, steps: texts }, i) => {
        // Sheet: the column that comes forward is at least as wide as its name
        const out = { '--left': `${i * pitch - row.middles[i]! + row.half[i]! + 2}px`, '--right': `${row.middles[i]! + row.half[i]! - (i + 1) * pitch + 2}px` };
        return (
          <button
            key={i}
            {...button(i)}
            style={out as CSSProperties}
            className={['versus-button', i === at && 'is-lit', i === rest && 'is-now-on', i === picked && 'is-picked'].filter(Boolean).join(' ')}
          >
            <span className="versus-track">
              {[valueBefore, value].map((amount, k) => (
                <span key={k} className={`versus-bar ${k ? 'is-now' : 'is-before'}${amount ? '' : ' is-nothing'}`} style={{ height: `${(amount / (best * headroom || 1)) * 100}%` }} />
              ))}
            </span>
            <span className="versus-day">{row.shown[i] && <span style={isTight ? { maxWidth: width, translate: `${row.middles[i]! - centerOf(i)}px` } : undefined}>{name}</span>}</span>
            {steps >= 0 && <span className={`versus-step${steps ? ' is-small' : ''}`}>{texts[steps]}</span>}
          </button>
        );
      })}
    </div>
  );
}
