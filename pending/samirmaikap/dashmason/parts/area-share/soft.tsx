'use client';

import { useMemo } from 'react';
import { pile } from './drawing';
import { EverydayCard, Figure, Moments, Parts, Stretched, pointing, useEveryday } from './everyday';
import type { AreaShareProps } from './shared';
import './soft.css';

/** Soft: soft bands with a round sign for each part. The part you press goes to the floor. */
export function ShareSoft(props: AreaShareProps) {
  const chart = useEveryday(props);
  const { parts, front, isEmpty } = chart;
  // The part in front stands on the floor, so its share can be read from zero. The others lie on it in their order
  const bands = useMemo(() => {
    const order = [front, ...parts.map((_, i) => i).filter((i) => i !== front)];
    return isEmpty ? [] : pile(parts.map(({ shares }) => shares), order);
  }, [parts, front, isEmpty]);
  return (
    <EverydayCard chart={chart} className="area-share-soft">
      <Figure chart={chart} />
      <div className="area-share-body" data-many={parts.length > 7 || undefined}>
        <div className="area-share-block">
          <div ref={chart.setBox} className="area-share-plot" style={{ height: props.height }} {...pointing(chart)}>
            {!isEmpty && (
              <Stretched chart={chart}>
                {bands.map(({ part, path }, i) => (
                  <path key={part} data-band={part} className={`area-share-band${i ? (i % 2 ? ' is-odd' : '') : ' is-front'}`} d={path} />
                ))}
              </Stretched>
            )}
            {!isEmpty && <i className="area-share-guide" />}
            <Moments chart={chart} />
          </div>
        </div>
        <Parts chart={chart}>
          {(i) => (
            <>
              <span className="area-share-sign" aria-hidden="true">
                {parts[i]!.icon ?? [...parts[i]!.name][0]}
              </span>
              <span className="area-share-name">{parts[i]!.name}</span> <b>{chart.percentOf(i)}</b>
            </>
          )}
        </Parts>
      </div>
    </EverydayCard>
  );
}
