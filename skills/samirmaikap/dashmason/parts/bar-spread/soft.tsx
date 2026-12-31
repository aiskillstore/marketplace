'use client';

import { Columns, EverydayCard } from './everyday';
import type { BarSpreadProps } from './everyday';
import { useBarSpread, widestRange } from './shared';
import './soft.css';

/** Soft: every group is a soft block, as high as what it holds. The chosen one stands on top in words. */
export function BarSpreadSoft(props: BarSpreadProps) {
  const chart = useBarSpread(props);
  const group = chart.groups[chart.at];
  const height = props.height ?? 256;
  return (
    <EverydayCard chart={chart} name="soft" height={height}>
      {group && (
        <div className="bar-spread-chosen" style={widestRange(chart)}>
          <span className="bar-spread-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <path d="M4 20h16M6.5 16v-3M10.2 16V9M13.8 16V6M17.5 16v-5" />
            </svg>
          </span>
          <p>
            <b className="bar-spread-range">{group.range}</b>
            <span className="bar-spread-share">{group.share}</span>
          </p>
        </div>
      )}
      <Columns chart={chart} height={height} gap={chart.width < 440 ? 4 : 6} free={2} />
    </EverydayCard>
  );
}
