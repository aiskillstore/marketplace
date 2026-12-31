'use client';

import { EverydayRace } from './everyday';
import type { RankRaceProps } from './shared';
import './two-tone.css';

/** Two-tone: the line you choose runs into the block with its name. */
export function RankRaceTwoTone(props: RankRaceProps) {
  return <EverydayRace chart={props} className="rank-race-two-tone" isBent />;
}
