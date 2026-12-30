'use client';

import { useState } from 'react';
import type { CSSProperties } from 'react';
import { fit, round } from './data';
import { icons } from './icons';
import { Card, Moments, useLive } from './shared';
import type { LiveProps } from './shared';
import './everyday.css';

/** Soft, Sheet and Two-tone: a column for every minute, the number and who is here above it, the newest one below. */
export function Everyday({ look, ...props }: LiveProps & { look: string }) {
  const live = useLive(props);
  const [pointed, point] = useState(-1);
  const { id, title, total, crowd, labels, from, now, moments, newest, at } = live;
  const most = Math.max(1, ...moments.map(({ count }) => count));
  /** The fewest minutes between two of them. */
  const closest = Math.min(9, ...moments.map(({ wait }) => wait || 9));
  const columns = Array.from({ length: 60 }, (_, i) => moments.findIndex(({ ago }) => ago === 59 - i));
  const read = moments[pointed] ? pointed : at;
  const reading = moments[read];

  // A button reaches halfway to the next one, so a press always finds the nearest
  const middleOf = (i: number) => (59.5 - moments[i]!.ago) / 60;
  const place = (i: number): CSSProperties => {
    const left = i ? (middleOf(i - 1) + middleOf(i)) / 2 : 0;
    const right = i < moments.length - 1 ? (middleOf(i) + middleOf(i + 1)) / 2 : 1;
    return { left: `${round(left * 100)}%`, width: `${round((right - left) * 100)}%` };
  };

  return (
    <Card live={live} className={`stat-live-everyday ${look}`}>
      <div className="stat-live-hour">
        <header className="stat-live-head">
          <span className="stat-live-icon">{props.icon ?? icons.clock}</span>
          <h3 id={id}>{title}</h3>
          <span className="stat-live-clock">{now}</span>
        </header>
        <div className="stat-live-body">
          <div className="stat-live-figures">
            <b className="stat-live-total" style={{ '--total': fit(total, 84, 155) } as CSSProperties}>
              {total}
            </b>
            {crowd !== undefined && (
              <div className="stat-live-people">
                <span className="stat-live-icon">{icons.people}</span>
                <p>
                  <b>{crowd}</b>
                  {labels.people}
                </p>
              </div>
            )}
          </div>
          <div className="stat-live-chart">
            <div className="stat-live-columns" style={{ '--closest': closest } as CSSProperties}>
              {columns.map((i, minute) => (
                <i
                  key={minute}
                  data-kind={i < 0 ? undefined : i === moments.length - 1 ? 'newest' : 'some'}
                  data-state={i >= 0 && i === read ? 'read' : undefined}
                  style={i < 0 ? undefined : { height: `${round((moments[i]!.count / most) * 100)}%` }}
                />
              ))}
              <Moments live={live} place={(_, i) => place(i)} onRead={point} />
            </div>
            <div className="stat-live-scale" aria-hidden="true">
              <span>{from}</span>
              {reading && (
                <b>
                  {reading.time}, {reading.since}
                </b>
              )}
              <span>{now}</span>
            </div>
          </div>
        </div>
      </div>
      <div className="stat-live-last" data-state={newest ? undefined : 'empty'}>
        <span className="stat-live-icon">{newest ? icons.tick : icons.clock}</span>
        <b className="stat-live-name">{newest ? newest.label || newest.time : labels.empty}</b>
        {newest && (
          <p>
            {newest.value && <b>{newest.value}</b>}
            <span>{newest.age}</span>
          </p>
        )}
      </div>
    </Card>
  );
}
