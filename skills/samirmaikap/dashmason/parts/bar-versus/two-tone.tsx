'use client';

import { Everyday, useEveryday } from './everyday';
import type { BarVersusProps } from './shared';
import './two-tone.css';

/** Two-tone: the two periods are two joined blocks of colour, above the drawing and in every day. */
export function BarVersusTwoTone(props: BarVersusProps) {
  return <Everyday chart={useEveryday(props)} className="versus-two-tone" hasBlocks />;
}
