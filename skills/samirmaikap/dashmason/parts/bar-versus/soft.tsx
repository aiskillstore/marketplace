'use client';

import { Everyday, useEveryday } from './everyday';
import type { BarVersusProps } from './shared';
import './soft.css';

/** Soft: every day is a soft track with both bars in it, and its name is a round button. */
export function BarVersusSoft(props: BarVersusProps) {
  return <Everyday chart={useEveryday(props)} className="versus-soft" />;
}
