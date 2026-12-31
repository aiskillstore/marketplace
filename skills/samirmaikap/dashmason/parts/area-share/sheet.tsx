'use client';

import type { CSSProperties } from 'react';
import { band } from './drawing';
import { EverydayCard, Figure, Moments, Parts, Stretched, pointing, useEveryday } from './everyday';
import type { AreaShareProps } from './shared';
import './sheet.css';

/** Sheet: every part has its own line on the sheet, all drawn to one scale. The line you press comes forward. */
export function ShareSheet(props: AreaShareProps) {
  const chart = useEveryday(props);
  const { parts, isEmpty } = chart;
  // The scale begins at zero. It ends at half, or at the largest share if that is more
  const top = Math.max(0.5, ...parts.flatMap(({ shares }) => shares));
  return (
    <EverydayCard chart={chart} className="area-share-sheet">
      <Figure chart={chart} />
      <div style={{ '--line': props.height && parts.length ? `${props.height / parts.length}px` : undefined } as CSSProperties}>
        <Parts chart={chart} {...pointing(chart, '.area-share-own')}>
          {(i) => (
            <>
              <span className="area-share-name">{parts[i]!.name}</span>
              <span className="area-share-own" aria-hidden="true">
                {!isEmpty && (
                  <Stretched chart={chart}>
                    <path data-band={i} className="area-share-band" d={band(parts[i]!.shares.map(() => 0), parts[i]!.shares.map((share) => share / top))} />
                  </Stretched>
                )}
                {!isEmpty && <i className="area-share-guide" />}
              </span>{' '}
              <b>{chart.percentOf(i)}</b>
            </>
          )}
        </Parts>
      </div>
      <div ref={chart.setBox} className="area-share-axis" {...pointing(chart)}>
        <Moments chart={chart} />
      </div>
    </EverydayCard>
  );
}
