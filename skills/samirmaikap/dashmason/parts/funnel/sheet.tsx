'use client';

import { Loss, Name, Panel } from './everyday';
import { useFunnel } from './shared';
import type { FunnelProps } from './shared';
import './sheet.css';

/** Sheet: one sheet with one bar a step. How many leave stands on the line in between, and one step comes forward. */
export function FunnelSheet(props: FunnelProps) {
  return (
    <Panel chart={useFunnel(props)} className="funnel-sheet">
      {(step) => (
        <>
          <Name>{step.label}</Name>
          <span className="funnel-track">
            <span className="funnel-bar" />
          </span>
          <b className="funnel-value">{step.value.exact}</b>
          <Loss step={step} />
        </>
      )}
    </Panel>
  );
}
