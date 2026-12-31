'use client';

import { widest } from './drawing';
import { EverydayCard, Season, usePointer } from './everyday';
import type { BarManyProps } from './everyday';
import { useBarMany } from './shared';
import './two-tone.css';

/** How high the best day is among the large bars. */
const tall = 148;

/** Two-tone: all days in a deep block, joined to the week you are in, in large bars. */
export function BarManyTwoTone(props: BarManyProps) {
  const chart = useBarMany(props);
  const { on, point } = usePointer(chart);
  const { days, weeks, weekdays, best, numbers, choose, width } = chart;
  const height = props.height ?? 140;
  const week = weeks.find(({ last }) => on <= last);

  // The first way to write the amounts that has room over all seven bars. If none has, only the day you are on has its amount
  const values = week?.days.map((i) => (i === null ? undefined : days[i]!.value)) ?? [];
  const written = numbers.map((write) => values.map((value) => (value === undefined ? '' : value === null ? '–' : write(value))));
  const amounts = written.find((all) => widest(all, 14) <= (width - 6 * 8) / 7 + 6);
  return (
    <EverydayCard chart={chart} name="two-tone" height={height}>
      <Season chart={chart} on={on} point={point} height={height} />
      {week && (
        <div className="bar-many-own" aria-hidden="true">
          <p>
            <span>{week.when}</span> <b>{week.amount}</b>
          </p>
          <div className="bar-many-seven" dir="ltr">
            {week.days.map((i, column) => (
              <div key={column} className={i === on ? 'is-on' : undefined} onClick={() => i !== null && choose(i)}>
                {i !== null && (
                  <>
                    <b>{amounts ? amounts[column] : i === on && written[2]![column]}</b>
                    <span className={`bar-many-large${days[i]!.size ? '' : ' is-nothing'}`} style={{ height: Number(((days[i]!.size / best) * tall).toFixed(2)) }} />
                  </>
                )}
                <span className="bar-many-weekday">{weekdays[column]}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </EverydayCard>
  );
}
