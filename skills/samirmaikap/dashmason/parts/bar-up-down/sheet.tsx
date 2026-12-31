'use client';

import type { CSSProperties } from 'react';
import { clamp, shorten } from './drawing';
import { Panel, useEntries } from './everyday';
import { useBarUpDown } from './shared';
import type { BarUpDown, BarUpDownProps } from './shared';
import './sheet.css';

/** Sheet: one line down the sheet is zero. Every month has its amount, and one comes forward. */
export function BarUpDownSheet(props: BarUpDownProps) {
  const chart = useBarUpDown(props);
  return (
    <Panel chart={chart} className="bar-up-down-sheet">
      <Rows chart={chart} />
    </Panel>
  );
}

/** One row for each entry: its name, its bar and its amount. */
function Rows({ chart }: { chart: BarUpDown }) {
  const { entries, best, worst, width, wide, props, hasDates } = chart;
  const { box, entryProps, classOf } = useEntries(chart);
  if (!entries.length) return <div className="bar-up-down-rows" style={{ height: props.height ?? 200 }} />;

  const count = entries.length;
  const all = best + worst || 1;
  const names = entries.map(({ name }) => (hasDates ? name : shorten(name, width * 0.26, (text) => wide(text, 16))));
  const nameWidth = Math.max(...names.map((name) => wide(name, 16)));
  // The amounts take no more than a third of the card
  const widest = (length: 'round' | 'brief') => Math.max(...entries.map(({ amount }) => wide(amount[length], 17)));
  const length = widest('round') > width / 3 ? 'brief' : 'round';
  const row = props.height ? clamp((props.height - 7) / count, 26, 60) : count < 9 ? 40 : count > 14 ? 28 : 31;
  const style = { '--best': best / all, '--worst': worst / all, '--name': `${Math.ceil(nameWidth)}px`, '--amount': `${Math.ceil(widest(length))}px`, '--row': `${row}px` };

  return (
    <div className="bar-up-down-rows" {...box} style={style as CSSProperties}>
      {entries.map(({ value, amount }, i) => (
        <button key={i} {...entryProps(i)} className={classOf(i)} style={{ '--part': Math.abs(value) / all } as CSSProperties}>
          <span className="bar-up-down-name">{names[i]}</span>
          <span className="bar-up-down-track">
            <span className="bar-up-down-bar" />
          </span>
          <b className="bar-up-down-amount">{amount[length]}</b>
        </button>
      ))}
    </div>
  );
}
