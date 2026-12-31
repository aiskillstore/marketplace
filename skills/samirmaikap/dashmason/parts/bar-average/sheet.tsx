'use client';

import { clamp, shorten } from './drawing';
import { AverageLine, Nothing, Panel, isNarrow, sharesOf, sidesOf, useDays } from './everyday';
import { useBarAverage, vars, widest } from './shared';
import type { BarAverageProps } from './shared';
import './sheet.css';

/** Sheet: one line for each day. The average runs down the sheet, and one day comes forward. */
export function BarAverageSheet(props: BarAverageProps) {
  const chart = useBarAverage(props, 7);
  const { entries, chosen, top, wide, width } = chart;
  const { height } = props;
  const { box, dayProps } = useDays(chart);
  const entry = entries[chosen];

  // The average stands beside the figure if there is room for both, or else on its own line
  const inner = width - sidesOf(width);
  const lineWidth = widest(chart, 15, ({ averageLine, trend }) => (wide(averageLine, 15) > wide(trend, 15) ? averageLine : trend));
  const length = lineWidth + widest(chart, 22, ({ mean }) => mean.round) + 12 > inner ? 'brief' : 'round';
  const asideWidth = Math.max(lineWidth, widest(chart, 22, ({ mean }) => mean[length])) + 20;
  const isBeside = !isNarrow(width) && asideWidth + widest(chart, 34, ({ amount }) => amount.exact) <= inner;
  const aside = entry && (
    <div className="bar-average-aside">
      <p>{entry.averageLine}</p>
      <b className="bar-average-mean">{entry.mean[length]}</b>
      <p className="bar-average-trend">{entry.trend}</p>
    </div>
  );

  // The column of the amounts is as wide as the longest one, and that never more than a third of the card
  const size = isNarrow(width) ? 15 : 16;
  const isBrief = widest(chart, size + 1, ({ amount }) => amount.round) > width / 3;
  const names = entries.map(({ name, number }) => shorten(`${name} ${number}`.trim(), width * 0.28, (text) => wide(text, size)));
  const row = height ? clamp((height - 13) / entries.length, 28, 64) : entries.length > 14 ? 30 : entries.length > 7 ? 36 : isNarrow(width) ? 40 : 44;
  const style = vars({
    '--name': `${Math.ceil(Math.max(0, ...names.map((name) => wide(name, size))))}px`,
    '--amount': `${Math.ceil(widest(chart, size + 1.5, ({ amount }) => (isBrief ? amount.brief : amount.round))) + 6}px`,
    '--row': `${row}px`,
  });

  return (
    <Panel chart={chart} className={`bar-average-sheet ${isBeside ? 'is-beside' : 'is-below'}`} aside={aside} asideWidth={isBeside ? asideWidth : 0}>
      {entry ? (
        <div className="bar-average-rows" {...box} style={style}>
          <AverageLine chart={chart} isDown />
          {entries.map((entry, i) => (
            <button key={i} {...dayProps(i)} style={sharesOf(entry, top)}>
              <span className="bar-average-name">{names[i]}</span>
              <span className="bar-average-track">
                <span className="bar-average-bar" />
              </span>
              <b className="bar-average-amount">{isBrief ? entry.amount.brief : entry.amount.round}</b>
            </button>
          ))}
        </div>
      ) : (
        <Nothing chart={chart} />
      )}
    </Panel>
  );
}
