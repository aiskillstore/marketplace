'use client';

import { useState } from 'react';
import type { CSSProperties, MouseEvent } from 'react';
import type { Row } from './data';
import { Card, useInSight, useRankRace, walk } from './shared';
import type { RankRaceProps } from './shared';
import './everyday.css';

type Props = {
  chart: RankRaceProps;
  className: string;
  /** The lines run in soft bends, not straight. */
  isBent: boolean;
};

/** Soft, Sheet and Two-tone: a line for each row from place to place, which ends at its name. The three differ in their styles. */
export function EverydayRace({ chart: props, className, isBent }: Props) {
  const chart = useRankRace(props);
  const { id, data, chosen, at, choose } = chart;
  const { title, labels, moments, rows, last } = data;
  /** The number of the row under the pointer. */
  const [near, setNear] = useState<number>();
  const [columns, lines] = [moments.length, rows.length];
  const scroller = useInSight(at, (at - 1) / columns, (at + 2) / columns);
  const letters = Math.max(0, ...moments.map(({ short }) => short.length));

  if (data.isEmpty || !chosen)
    return (
      <Card chart={chart} className={`rank-race-everyday ${className}`}>
        <h3 id={id}>{title}</h3>
        <div className="rank-race-empty">
          <Icon d="M5 8h14l-1 12H6zM9 8V7a3 3 0 0 1 6 0v1" />
          <p>
            <b>{labels.empty}</b>
            {labels.hint}
          </p>
        </div>
      </Card>
    );

  const news = data.story(chosen, at);
  const final = data.order(last);
  /** The moment and the row under the pointer. */
  const find = ({ currentTarget, clientX, clientY }: MouseEvent) => {
    const { left, top, width, height } = currentTarget.getBoundingClientRect();
    const moment = Math.max(0, Math.min(last, Math.floor(((clientX - left) / width) * columns)));
    const place = 1 + Math.floor(((clientY - top) / height) * lines);
    return { moment, row: rows.find(({ places }) => places[moment] === place) };
  };
  const markOf = (row: Row) => ({ 'data-on': row === chosen || undefined, 'data-near': row.index === near || undefined });

  return (
    <Card chart={chart} className={`rank-race-everyday ${className}`}>
      <h3 id={id}>{title}</h3>
      <strong>{data.headline(chosen)}</strong>
      <p className="rank-race-sentence">{data.sentence(chosen, at)}</p>
      <p className="rank-race-happened">
        <Icon d={news.trend > 0 ? 'M6 18L18 6M9 6h9v9' : news.trend < 0 ? 'M6 6l12 12M18 9v9H9' : 'M5 9.500h14M5 14.500h14'} />
        <span>
          <small>{moments[at]!.long}</small>
          <span aria-live="polite">{news.text}</span>
        </span>
      </p>
      <div className="rank-race-field" style={{ '--rows': lines, '--moments': columns, '--letters': letters } as CSSProperties}>
        <div className="rank-race-tracks" aria-hidden="true">
          {final.map((row, i) => (
            <i key={i} data-on={row === chosen || undefined} />
          ))}
        </div>
        {/* The names keep the place and the amount of the last moment, where their lines end */}
        <div className="rank-race-names" role="radiogroup" aria-label={labels.names} onKeyDown={walk}>
          {final.map((row) => {
            const [place, value] = [row.places[last], row.values[last]];
            const isOn = row === chosen;
            return (
              <button
                key={row.index}
                type="button"
                role="radio"
                title={row.name}
                aria-checked={isOn}
                aria-label={`${data.spoken(row, last, row.name)} ${moments[last]!.inWords}`}
                tabIndex={isOn ? 0 : -1}
                onClick={() => choose(row)}
                onPointerEnter={() => setNear(row.index)}
                onPointerLeave={() => setNear(undefined)}
              >
                <b>{place ?? '–'}</b>
                <span>
                  <span className="rank-race-label">{row.name}</span>
                  <small>{value == null ? labels.noNumber : data.numbers.full(value)}</small>
                </span>
              </button>
            );
          })}
        </div>
        <div ref={scroller} className="rank-race-scroller">
          <div className="rank-race-wide">
            <div
              className="rank-race-plot"
              aria-hidden="true"
              onClick={(event) => {
                const { row, moment } = find(event);
                choose(row, moment);
              }}
              onPointerMove={(event) => setNear(find(event).row?.index)}
              onPointerLeave={() => setNear(undefined)}
            >
              <i className="rank-race-now" style={{ '--x': at } as CSSProperties} />
              <svg viewBox={`0 0 ${columns * 100} ${lines * 100}`} preserveAspectRatio="none">
                {/* The chosen one is drawn last, so it lies on top */}
                {[...rows.filter((row) => row !== chosen), chosen].map((row) => (
                  <g key={row.index} {...markOf(row)}>
                    <path className="rank-race-casing" d={lineOf(row, isBent)} />
                    <path d={lineOf(row, isBent)} />
                  </g>
                ))}
              </svg>
              {rows.flatMap((row) =>
                row.places.map((place, moment) =>
                  place === null ? null : (
                    <i key={`${row.index} ${moment}`} className="rank-race-dot" {...markOf(row)} data-at={moment === at || undefined} style={{ '--x': moment, '--y': place - 1 } as CSSProperties}>
                      {row === chosen && place}
                    </i>
                  ),
                ),
              )}
            </div>
            <div className="rank-race-times" role="radiogroup" aria-label={labels.times} onKeyDown={walk}>
              {moments.map(({ time, short, long }, i) => (
                <button key={time} type="button" role="radio" aria-checked={i === at} aria-label={data.spoken(chosen, i, long)} tabIndex={i === at ? 0 : -1} onClick={() => choose(undefined, i)}>
                  <span>{short}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}

const Icon = ({ d }: { d: string }) => (
  <i className="rank-race-icon">
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path d={d} />
    </svg>
  </i>
);

/** One line from place to place, 100 units to a moment and to a place. It breaks where there is no number, and runs on into its name when it is there at the end. */
function lineOf({ places }: Row, isBent: boolean) {
  let line = '';
  let before: number | undefined;
  places.forEach((place, i) => {
    const [x, y] = [i * 100 + 50, place === null ? undefined : place * 100 - 50];
    if (y !== undefined) line += before === undefined ? `M${x} ${y}h.1` : isBent ? `C${x - 50} ${before} ${x - 50} ${y} ${x} ${y}` : `L${x} ${y}`;
    before = y;
  });
  return before === undefined ? line : `${line}h50`;
}
