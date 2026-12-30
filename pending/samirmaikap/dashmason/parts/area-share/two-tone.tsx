'use client';

import { band } from './drawing';
import { EverydayCard, Moments, Parts, Stretched, pointing, useEveryday } from './everyday';
import { Steady } from './shared';
import type { AreaShareProps } from './shared';
import './two-tone.css';

/** Two-tone: one part against everything else, as two blocks of colour that fill the drawing. */
export function ShareTwoTone(props: AreaShareProps) {
  const chart = useEveryday(props);
  const { parts, front, at, isEmpty, write, words } = chart;
  const part = parts[front];
  /** What the figure of the part in front leaves, so both add up to 100%. */
  const restOf = (share: number) => write(share < 0.005 || share >= 0.995 ? 1 - share : 1 - Math.round(share * 100) / 100);
  return (
    <EverydayCard chart={chart} className="area-share-two-tone">
      {part && (
        <div className="area-share-pair">
          <div className="is-front">
            <span className="area-share-name">{part.name}</span>
            <Steady className="area-share-figure" texts={part.percents}>
              {chart.percentOf(front)}
            </Steady>
          </div>
          <div>
            <span className="area-share-name">{words.rest}</span>
            <Steady className="area-share-figure" texts={part.shares.map(restOf)}>
              {isEmpty ? write(0) : restOf(part.shares[at]!)}
            </Steady>
          </div>
        </div>
      )}
      <div ref={chart.setBox} className="area-share-plot" data-empty={isEmpty || undefined} style={{ height: props.height }} {...pointing(chart)}>
        {!isEmpty && part && (
          <Stretched chart={chart}>
            <path data-band={front} className="area-share-band is-front" d={band(part.shares.map(() => 0), part.shares)} />
          </Stretched>
        )}
        {!isEmpty && <i className="area-share-guide" />}
        <Moments chart={chart} />
      </div>
      <Parts chart={chart}>{(i) => parts[i]!.name}</Parts>
    </EverydayCard>
  );
}
