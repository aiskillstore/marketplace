'use client';

import { EverydayGauge } from './everyday';
import type { GaugeProps } from './shared';
import './two-tone.css';

/** Two-tone: blocks with a small gap. The scale stands up, every range beside its name. */
export function GaugeTwoTone(props: GaugeProps) {
  return <EverydayGauge look="two-tone" {...props} />;
}
