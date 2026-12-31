'use client';

import { EverydayRanking } from './everyday';
import { useRanking, useRulers } from './shared';
import type { BarRankingProps } from './shared';
import './two-tone.css';

/** Two-tone: the bar grows out of the name, and both change colour when you press them. */
export function BarRankingTwoTone(props: BarRankingProps) {
  const ranking = useRanking(props);
  const { rows } = ranking;
  const { room, sizeOf, rulers } = useRulers(rows.map(({ amount }) => ({ text: amount })));
  const places = rows.map(({ part }, i) => {
    const amount = sizeOf(i).width;
    if (part * room >= amount + 24) return 'in';
    return part * room + amount + 14 <= room ? 'beside' : 'under';
  });
  // One amount too long for its place, and all go under their names. They belong in one line
  const isUnder = places.includes('under');
  return <EverydayRanking ranking={ranking} className="bar-ranking-two-tone" rulers={rulers} placeOf={(i) => (isUnder ? 'under' : places[i]!)} />;
}
