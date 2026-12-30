'use client';

import { Columns, Panel } from './everyday';
import { useBarUpDown } from './shared';
import type { BarUpDownProps } from './shared';
import './two-tone.css';

/** Two-tone: the name in one tone, won or lost in the other. Both sums stand above. */
export function BarUpDownTwoTone(props: BarUpDownProps) {
  const chart = useBarUpDown(props);
  const { won, lost, entries, width, wide } = chart;
  // Both sums in the longest writing that fits into half of the card
  const length = (['exact', 'round'] as const).find((one) => Math.max(wide(won[one], 20), wide(lost[one], 20)) < width / 2 - 48) ?? 'brief';
  return (
    <Panel chart={chart} className="bar-up-down-two-tone">
      {entries.length > 0 && (
        <div className="bar-up-down-sums">
          {[won, lost].map((sum, i) => (
            <p key={i}>
              {sum.label}
              <b>{sum[length]}</b>
            </p>
          ))}
        </div>
      )}
      <Columns chart={chart} />
    </Panel>
  );
}
