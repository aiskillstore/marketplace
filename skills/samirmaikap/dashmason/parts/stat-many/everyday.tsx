'use client';

import type { CSSProperties } from 'react';
import type { Figure } from './data';
import { icons } from './icons';
import { useMany, useWalk } from './shared';
import type { ManyProps } from './shared';
import './everyday.css';

const marks = { better: icons.tick, same: icons.minus, worse: icons.attention };

/** Tells better from worse with a shape as well as with a colour. */
function Mark({ trend }: { trend: Figure['trend'] }) {
  return trend && <span className="stat-many-mark">{marks[trend]}</span>;
}

/** Soft, Sheet and Two-tone: every figure on a tile, and the one that has the word large in front. */
export function Everyday({ look, ...props }: ManyProps & { look: string }) {
  const many = useMany(props);
  const { figures, open, label, none } = many;
  const { button } = useWalk(many, figures.map((_, i) => i));
  const front = figures[open];
  /** A long figure is set smaller. The mark beside it takes the room of some letters. */
  const lettersOf = (letters: number) => ({ '--letters': letters }) as CSSProperties;

  if (!front)
    return (
      <section className={`stat-many stat-many-everyday ${look}`} aria-label={label}>
        <div className="stat-many-card">
          <div className="stat-many-front" data-state="empty">
            <span className="stat-many-icon">{icons.chart}</span>
            <h3>{none}</h3>
          </div>
        </div>
      </section>
    );

  return (
    <section className={`stat-many stat-many-everyday ${look}`} aria-label={label}>
      <div className="stat-many-card" data-state="some">
        <div className="stat-many-front" data-trend={front.trend} aria-live="polite">
          <span className="stat-many-icon">{props.items[open]?.icon ?? icons.chart}</span>
          <h3>{front.name}</h3>
          <div className="stat-many-figure">
            <b style={lettersOf(front.value.length)}>{front.value}</b>
            {front.line && (
              <p>
                <Mark trend={front.trend} />
                {front.line}
              </p>
            )}
          </div>
        </div>
        <div className="stat-many-tiles" role="group" aria-label={label}>
          {figures.map(({ name, value, trend, spoken }, i) => (
            <button key={i} {...button(i)} className="stat-many-tile" data-trend={trend} aria-pressed={i === open} aria-label={spoken}>
              <span className="stat-many-icon">{props.items[i]?.icon ?? icons.chart}</span>
              <span className="stat-many-text">
                <b style={lettersOf(value.length + (trend === 'worse' ? 2.5 : 0))}>{value}</b>
                {trend === 'worse' && <Mark trend={trend} />}
                <span>{name}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
