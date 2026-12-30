'use client';

import { EverydayRanking } from './everyday';
import { useRanking } from './shared';
import type { BarRankingProps } from './shared';
import './soft.css';

/** Soft: every bar lies in its own soft track, with its place in a round button. */
export function BarRankingSoft(props: BarRankingProps) {
  return <EverydayRanking ranking={useRanking(props)} className="bar-ranking-soft" />;
}
