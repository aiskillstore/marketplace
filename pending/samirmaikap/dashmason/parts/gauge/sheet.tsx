'use client';

import { EverydayGauge } from './everyday';
import type { GaugeProps } from './shared';
import './sheet.css';

/** Sheet: one sheet with a line round it. The scale runs from edge to edge, and the value comes forward over it. */
export function GaugeSheet(props: GaugeProps) {
  return <EverydayGauge look="sheet" {...props} />;
}
