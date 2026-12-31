'use client';

import { EverydayRace } from './everyday';
import type { RankRaceProps } from './shared';
import './sheet.css';

/** Sheet: every place is a line of the sheet, and the one you press comes forward. */
export function RankRaceSheet(props: RankRaceProps) {
  return <EverydayRace chart={props} className="rank-race-sheet" isBent={false} />;
}
