'use client';

import type { ReactNode } from 'react';
import { Card, Empty, More, Title, buttonOf } from './shared';
import type { Ranking } from './shared';
import './everyday.css';

type Props = {
  ranking: Ranking;
  className: string;
  /** Two-tone: where the amount of row i stands. In the bar, beside it, or under the name. Without it the amount has a place of its own at the end of the row. */
  placeOf?: (i: number) => 'in' | 'beside' | 'under';
  /** Something to measure the room for the bars with. */
  rulers?: ReactNode;
};

/** Soft, Sheet and Two-tone: the one in front above in large type, and one row for each. The three differ in their styles only. */
export function EverydayRanking({ ranking, className, placeOf, rulers }: Props) {
  const { shown, at, say } = ranking;
  const front = shown[at];
  if (!front)
    return (
      <Card ranking={ranking} className={`bar-ranking-everyday ${className}`}>
        <Title ranking={ranking} />
        <Empty ranking={ranking} />
      </Card>
    );

  return (
    <Card ranking={ranking} className={`bar-ranking-everyday ${className}`} mark={placeOf?.(0) === 'under' ? 'under' : undefined}>
      <header className="bar-ranking-head">
        <Title ranking={ranking} />
        <strong style={{ fontSize: `min(32px, (100cqi - 48px) / ${(front.amount.length * 0.62).toFixed(2)})` }}>{front.amount}</strong>
        <p>
          <b title={front.name}>{front.name}</b>
          <span>{at ? front.share : say('best')}</span>
        </p>
      </header>
      <div className="bar-ranking-rows" role="group" aria-labelledby={ranking.id}>
        {rulers}
        {shown.map(({ name, amount, part }, i) => {
          const place = placeOf?.(i);
          const sum = <b className="bar-ranking-amount">{amount}</b>;
          return (
            <button key={i} {...buttonOf(ranking, i)} className="bar-ranking-line" data-nothing={!part || undefined} data-amount={place}>
              <i className="bar-ranking-place">{i + 1}</i>
              <span className="bar-ranking-name" title={name}>
                <b>{name}</b>
                {place === 'under' && sum}
              </span>
              <span className="bar-ranking-track">
                <span className="bar-ranking-bar" style={{ width: `${part * 100}%` }}>
                  {(place === 'in' || place === 'beside') && sum}
                </span>
              </span>
              {!place && sum}
            </button>
          );
        })}
      </div>
      <More ranking={ranking} />
    </Card>
  );
}
