'use client';

import { Loss, Name, Panel } from './everyday';
import { useFunnel } from './shared';
import type { FunnelProps } from './shared';
import './soft.css';

/** Soft: every step is a block with its number and its bar. Between two blocks stands how many leave. */
export function FunnelSoft(props: FunnelProps) {
  return (
    <Panel chart={useFunnel(props)} className="funnel-soft">
      {(step, i) => (
        <>
          <span className="funnel-order">{i + 1}</span>
          <Name>{step.label}</Name>
          <b className="funnel-value">{step.value.exact}</b>
          <span className="funnel-track">
            <span className="funnel-bar" />
          </span>
          <Loss step={step} />
        </>
      )}
    </Panel>
  );
}
