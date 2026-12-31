'use client';

import { AverageLine, Icon, Nothing, Panel, columnsOf, isNarrow, namesOf, sharesOf, useDays } from './everyday';
import { useBarAverage } from './shared';
import type { BarAverageProps } from './shared';
import './soft.css';

/** Soft: a bar for each day and the average as one soft line across. An arrow says above or under. */
export function BarAverageSoft(props: BarAverageProps) {
  const chart = useBarAverage(props, 7);
  const { entries, chosen, top, wide, width } = chart;
  const { box, dayProps } = useDays(chart);
  const { pitch, room, style } = columnsOf(chart, true, 124);
  const names = namesOf(chart, pitch, room, 15);
  const entry = entries[chosen];
  // What the line below has left beside its icon and the space around it
  const [most, size] = isNarrow(width) ? [width - 111, 20] : [width - 141, 22];
  const isLong = entries.some(({ averageLine, trend, mean }) => Math.max(wide(averageLine, 15), wide(trend, 15)) + wide(mean.round, size) > most);

  return (
    <Panel chart={chart} className="bar-average-soft">
      {entry ? (
        <>
          <div className="bar-average-columns" {...box} style={style}>
            <AverageLine chart={chart} />
            {entries.map((entry, i) => (
              <button key={i} {...dayProps(i)} style={sharesOf(entry, top)}>
                <span className="bar-average-track">
                  <span className="bar-average-bar" />
                  {room >= 24 && entry.hasNumber && <Icon name={entry.isOver ? (entry.signed.startsWith('+') ? 'up' : 'level') : 'down'} />}
                </span>
                <span className="bar-average-name">{names[i]}</span>
              </button>
            ))}
          </div>
          <div className="bar-average-item">
            <Icon name={entry.trend ? entry.turn : 'level'} />
            <div>
              <p>{entry.averageLine}</p>
              <p className="bar-average-trend">{entry.trend}</p>
            </div>
            <b className="bar-average-mean">{isLong ? entry.mean.brief : entry.mean.round}</b>
          </div>
        </>
      ) : (
        <Nothing chart={chart} />
      )}
    </Panel>
  );
}
