'use client';

import type { CSSProperties } from 'react';
import { useWell, widthOf } from './shared';
import type { Entry, StatWellProps } from './shared';
import './everyday.css';

/** The card that Soft, Sheet and Two-tone share. `look` is the class name of the design, and its stylesheet does the rest. */
export function EverydayCard({ look, ...props }: StatWellProps & { look: string }) {
  const { label, front, list, box, choose, handleKey } = useWell(props);
  const { name, status, state, icon, button } = front;
  // What it is stands small over how it is. Without a name of its own, the answer is what stands large
  const [small, large] = front.isAll || !status ? [status, name] : [name, status];
  const columns = list.length === 3 || list.length > 4 ? 3 : Math.min(2, list.length);

  return (
    <section className={`stat-well-everyday ${look}`} aria-label={label} onKeyDown={handleKey}>
      <div className="stat-well-everyday-front" data-open={state === 'open' || undefined} ref={box} tabIndex={-1}>
        {state !== 'none' && (
          <div className="stat-well-everyday-top">
            <span className="stat-well-everyday-picture">{state === 'well' ? <Mark isOpen={false} /> : icon ?? <Mark isOpen />}</span>
          </div>
        )}
        <div className="stat-well-everyday-words" aria-live="polite">
          {small && <h3 className="stat-well-everyday-small">{small}</h3>}
          <p className="stat-well-everyday-large" style={{ '--length': Math.round(widthOf(large) * 100) / 100 } as CSSProperties}>
            {large}
          </p>
        </div>
        {button && (
          <button type="button" className="stat-well-everyday-button" data-back={button.isBack || undefined} onClick={button.onClick}>
            {button.text}
          </button>
        )}
      </div>
      {list.length > 0 && (
        <ul className="stat-well-everyday-list" role="list" data-columns={columns}>
          {list.map((entry) => (
            <li key={entry.name}>
              {entry.isWaiting ? (
                <button className="stat-well-everyday-tile" data-open {...choose(entry)}>
                  <Inside {...entry} />
                </button>
              ) : (
                <div className="stat-well-everyday-tile">
                  <Inside {...entry} />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Inside({ name, status, icon, isWaiting }: Entry) {
  return (
    <>
      <span className="stat-well-everyday-icon">{icon}</span>
      <span className="stat-well-everyday-text">
        <b>{name}</b>
        <span>{status}</span>
      </span>
      <span className="stat-well-everyday-mark">
        <Mark isOpen={isWaiting} />
      </span>
    </>
  );
}

/** A tick, or "look here". So the colour never says it alone. */
function Mark({ isOpen }: { isOpen: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={isOpen ? 'M12 5v8M11.4 18a.6.6 0 1 0 1.2 0a.6.6 0 1 0-1.2 0' : 'M5 12.5l4.5 4.5L19 7.5'} />
    </svg>
  );
}
