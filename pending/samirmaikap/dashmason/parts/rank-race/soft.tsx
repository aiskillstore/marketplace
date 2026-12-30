'use client';

import { EverydayRace } from './everyday';
import type { RankRaceProps } from './shared';
import './soft.css';

/** Soft: soft lines run from place to place, and each ends in the round place beside its name. */
export function RankRaceSoft(props: RankRaceProps) {
  return <EverydayRace chart={props} className="rank-race-soft" isBent />;
}
