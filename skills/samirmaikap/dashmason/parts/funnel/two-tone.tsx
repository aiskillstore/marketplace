'use client';

import { Name, Panel } from './everyday';
import { useFunnel } from './shared';
import type { FunnelProps, Step } from './shared';
import './two-tone.css';

/** Two-tone: the name joins its bar. One tone goes on to the next step, the other one leaves. */
export function FunnelTwoTone(props: FunnelProps) {
  const chart = useFunnel(props);
  const { wide } = chart;
  const isNarrow = chart.width <= 480;
  // The bars get what the names leave free
  const track = chart.width - (isNarrow ? 161 : 223);
  const wordsOf = ({ share, tag }: Step) => (isNarrow ? share : tag);
  const longest = Math.max(0, ...chart.steps.map((step) => wide(wordsOf(step), 14, 600))) + (isNarrow ? 16 : 24);

  /** The words of a loss stand on the part that leaves, or behind the bar, or on the part that goes on: the first one with room. */
  const placeOf = ({ gone, size }: Step) => (gone * track >= longest ? 'gone' : (1 - size) * track >= longest ? 'behind' : 'bar');

  /** Is there a part that goes on? One that is no longer than the gap behind it is left out. */
  const goesOn = ({ gone, size }: Step) => (size - gone) * track > (gone ? 3 : 0);

  return (
    <Panel chart={chart} className="funnel-two-tone">
      {(step) => {
        const place = placeOf(step);
        const words = !step.isLast && <span className="funnel-loss">{wordsOf(step)}</span>;
        return (
          <>
            <span className="funnel-label">
              <Name>{step.label}</Name>
              <b className="funnel-value">{step.value.exact}</b>
            </span>
            <span className="funnel-track">
              {goesOn(step) && <span className={`funnel-bar${step.gone > 0 ? ' is-parted' : ''}`}>{place === 'bar' && words}</span>}
              {step.gone > 0 && <span className="funnel-gone">{place === 'gone' && words}</span>}
              {place === 'behind' && words}
            </span>
          </>
        );
      }}
    </Panel>
  );
}
