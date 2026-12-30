'use client';

import { EverydayRanking } from './everyday';
import { useRanking } from './shared';
import type { BarRankingProps } from './shared';
import './sheet.css';

/** Sheet: all rows on one sheet with a fine line around it. The one you press comes forward. */
export function BarRankingSheet(props: BarRankingProps) {
  return <EverydayRanking ranking={useRanking(props)} className="bar-ranking-sheet" />;
}
