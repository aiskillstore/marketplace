'use client';

import { Nothing, Panel, columnsOf, isNarrow, namesOf, sharesOf, sidesOf, useDays } from './everyday';
import { useBarAverage, widest } from './shared';
import type { BarAverageProps } from './shared';
import './two-tone.css';

/** Two-tone: the usual in one tone, what lies above it in the other. A hollow piece is what was missing. */
export function BarAverageTwoTone(props: BarAverageProps) {
  const chart = useBarAverage(props, 7);
  const { entries, chosen, top, wide, width } = chart;
  const { box, dayProps } = useDays(chart);
  const { pitch, room, style } = columnsOf(chart, false, 40);
  const names = namesOf(chart, pitch, room - 6, 15);
  // Names that are wider than their piece stand under it without one
  const isPlain = names.some((name) => wide(name, 15) > room - 6);
  const entry = entries[chosen];
  // Both amounts in the longest writing that fits into half of the card
  const half = (width - sidesOf(width)) / 2 - (isNarrow(width) ? 26 : 34);
  const isLong = widest(chart, 22, ({ mean }) => mean.round) > half;

  return (
    <Panel chart={chart} className="bar-average-two-tone" hasOnlyDay>
      {entry ? (
        <>
          <div className={`bar-average-pair${entry.isOver ? '' : ' is-under'}`}>
            <p>
              {entry.averageLine}
              <b>{isLong ? entry.mean.brief : entry.mean.round}</b>
            </p>
            <p>
              {entry.hasNumber ? entry.side : '\u00a0'}
              <b>{entry.distance}</b>
            </p>
          </div>
          <div className={`bar-average-columns${isPlain ? ' is-plain' : ''}`} {...box} style={style}>
            {entries.map((entry, i) => (
              <button key={i} {...dayProps(i)} style={sharesOf(entry, top)}>
                <span className="bar-average-track">
                  <span className="bar-average-bar" />
                  <span className="bar-average-rest" />
                  <span className="bar-average-step" />
                </span>
                <span className="bar-average-name">{names[i]}</span>
              </button>
            ))}
          </div>
        </>
      ) : (
        <Nothing chart={chart} />
      )}
    </Panel>
  );
}
