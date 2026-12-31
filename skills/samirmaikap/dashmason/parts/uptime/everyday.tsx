'use client';

import { useState } from 'react';
import type { CSSProperties, KeyboardEvent, PointerEvent } from 'react';
import type { Piece, UptimeProps } from './data';
import { freeMonths } from './drawing';
import { Sample, pieceAfter, useUptime } from './shared';
import './everyday.css';

const icons = { good: 'M5 12.5l4.5 4.5L19 7.5', down: 'M12 5v8M11.4 18a.6.6 0 1 0 1.2 0a.6.6 0 1 0-1.2 0' };

type EverydayProps = {
  chart: UptimeProps;
  className: string;
  /** Soft: a round sign says how the service runs today. */
  hasSign?: boolean;
  /** What stands beside the days, in pixels: in a narrow card, and in a wide one. The names of the months count with it. */
  beside: readonly [narrow: number, wide: number];
};

/** The card of Soft, Sheet and Two-tone: the words above, one row for each service, and the months below. */
export function Everyday({ chart, className, hasSign, beside }: EverydayProps) {
  const { data, setCard, width, wide } = useUptime(chart);
  const { title, services, breaks, days, longest, good, span, months, today, summary, empty } = data;
  const [picked, pick] = useState<number | null>(null);
  const [stop, setStop] = useState<number | null>(null);

  const piece: Piece | undefined = picked === null ? undefined : breaks[picked];
  const front = piece ?? longest;
  const home = stop !== null && stop < breaks.length ? stop : longest ? breaks.indexOf(longest) : 0;
  const strip = Math.max(80, width - beside[width > 480 ? 1 : 0]);
  const names = freeMonths(months.map(({ day, name }) => ({ name, at: (day / days) * strip, width: wide(name, 14) })), strip - wide(today, 14));

  // The fault that is nearest to the pointer. Without one, the fault that has the keys is read again
  const pickFrom = (box: HTMLElement, near?: { service: number; x: number }) => {
    const buttons = [...box.querySelectorAll('button')];
    let best = buttons.findIndex((button) => button === document.activeElement);
    let least = 16;
    buttons.forEach((button, i) => {
      if (breaks[i]?.service !== near?.service) return;
      const { left, width } = button.getBoundingClientRect();
      const far = Math.abs(left + width / 2 - near!.x);
      if (far < least) [least, best] = [far, i];
    });
    pick(best < 0 ? null : best);
  };
  const onPointerMove = ({ target, currentTarget, clientX }: PointerEvent<HTMLElement>) => {
    const row = (target as Element).closest('.uptime-row');
    pickFrom(currentTarget, row ? { service: [...currentTarget.children].indexOf(row), x: clientX } : undefined);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const buttons = [...event.currentTarget.querySelectorAll('button')];
    const to = pieceAfter(event.key, buttons.indexOf(event.target as HTMLButtonElement), buttons.length);
    if (to === undefined) return;
    event.preventDefault();
    buttons[to]!.focus();
  };

  return (
    <section ref={setCard} className={`uptime uptime-everyday ${className}`} aria-label={title} style={{ '--beside': `${beside[0]}px`, '--beside-wide': `${beside[1]}px` } as CSSProperties}>
      <div className="uptime-panel">
        <header className="uptime-head">
          <h3 className="uptime-title">{title}</h3>
          <p className="uptime-figure">{piece?.amount ?? (services.length ? good.whole : empty)}</p>
          <p className="uptime-line">{piece ? `${services[piece.service]!.name}, ${piece.span}` : services.length > 0 && span}</p>
        </header>
        <div className="uptime-rows" role="group" dir="ltr" aria-label={summary} style={{ '--days': days } as CSSProperties} onPointerMove={onPointerMove} onPointerLeave={({ currentTarget }) => pickFrom(currentTarget)} onKeyDown={onKeyDown}>
          {services.map(({ name, percent, isDown }, service) => (
            <div key={service} className={`uptime-row${service === front?.service ? ' is-front' : ''}`}>
              {hasSign && <Sign isDown={isDown[days - 1]!} />}
              <div className="uptime-name">
                <span>{name}</span>
                <span className="uptime-percent">{percent}</span>
              </div>
              <div className="uptime-block">
                <div className="uptime-strip">
                  <Days isDown={isDown} />
                  {breaks.map(
                    ({ service: owner, from, to, spoken }, i) =>
                      owner === service && (
                        <button
                          key={i}
                          type="button"
                          className={i === picked ? 'is-picked' : undefined}
                          aria-label={spoken}
                          tabIndex={i === home ? 0 : -1}
                          style={{ '--at': (from + to) / 2 / days } as CSSProperties}
                          onFocus={() => {
                            pick(i);
                            setStop(i);
                          }}
                          onBlur={() => pick(null)}
                        />
                      ),
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
        {services.length > 0 && (
          <div className="uptime-months" dir="ltr" aria-hidden="true">
            {names.map(({ name, at }) => (
              <span key={at} style={{ left: `${(at / strip) * 100}%` }}>
                {name}
              </span>
            ))}
            <b>{today}</b>
          </div>
        )}
      </div>
      <Sample />
    </section>
  );
}

const Sign = ({ isDown }: { isDown: boolean }) => (
  <span className={`uptime-sign${isDown ? ' is-down' : ''}`} aria-hidden="true">
    <svg viewBox="0 0 24 24">
      <path d={isDown ? icons.down : icons.good} />
    </svg>
  </span>
);

/** Every day is one thin line. A day with a fault has another colour and is taller. */
function Days({ isDown }: { isDown: boolean[] }) {
  const lines = (down: boolean) => isDown.map((one, day) => (one === down ? `M${day + 0.5} ${down ? '5V31' : '12V24'}` : '')).join('');
  return (
    <svg viewBox={`0 0 ${isDown.length} 36`} preserveAspectRatio="none" aria-hidden="true">
      <path className="uptime-good" d={lines(false)} />
      <path className="uptime-down" d={lines(true)} />
    </svg>
  );
}
