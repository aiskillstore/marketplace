'use client';

import { EverydayGauge } from './everyday';
import type { GaugeProps } from './shared';
import './soft.css';

/** Soft: a round block. The scale is a thick arc, and a round button lies where the value is. */
export function GaugeSoft(props: GaugeProps) {
  return <EverydayGauge look="soft" {...props} />;
}
