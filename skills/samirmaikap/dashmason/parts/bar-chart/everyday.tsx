'use client';

import type { CSSProperties } from 'react';
import { nameRow, widest, widthOf } from './drawing';
import { Empty, buttonOf, groupOf } from './shared';
import type { BarChart } from './shared';
import './everyday.css';

/** The space between two bars. Narrow cards have a little less. */
const gap = 8;
/** The best bar keeps a piece of free room above it. */
const headroom = 1.12;

/** The bars of Soft, Sheet and Two-tone: a row of buttons, each with its track, its amount and its name. `lift`: how much wider the lit one is at each side. */
export function Columns({ chart, lift = 0 }: { chart: BarChart; lift?: number }) {
  const { bars, best, rest, at, picked, width, props, hasDates } = chart;
  if (!bars.length)
    return (
      <div className="bar-columns" style={{ height: props.height }}>
        <Empty chart={chart} height="100%" />
      </div>
    );

  const pitch = width / bars.length;
  const names = bars.map(({ name }) => name);
  const centerOf = (i: number) => (i + 0.5) * pitch;
  const reach = lift && Math.max(pitch / 2 + lift, widest(bars.map(({ short }) => short), 14) / 2 + 2);
  const row = nameRow({ names, centers: names.map((_, i) => centerOf(i)), size: 15, width, hasDates, rest, chosen: at, reach });
  const isTight = !row.isCut && widest(names, 15) > pitch - gap;
  const isCrowded = widest(bars.map(({ short }) => short), 14) > pitch - gap;

  return (
    <div
      className="bar-columns"
      data-tight={isTight || undefined}
      data-crowded={isCrowded || undefined}
      style={{ height: props.height, '--count': bars.length } as CSSProperties}
      {...groupOf(chart)}
    >
      {bars.map(({ name, value, amount, short, layers }, i) => {
        const button = buttonOf(chart, i);
        const share = value / (best * headroom || 1);
        const isWide = widthOf(amount, 15) <= pitch + 14;
        const column = ['bar-column', !value && 'is-nothing', share < 0.16 && 'is-low'].filter(Boolean).join(' ');
        // Sheet: the column that comes forward is at least as wide as its amount and its name
        const amountHalf = widthOf(short, 14) / 2;
        const out = {
          '--left': `${i * pitch - Math.min(centerOf(i) - amountHalf, row.middles[i]! - row.half[i]!) + 2}px`,
          '--right': `${Math.max(centerOf(i) + amountHalf, row.middles[i]! + row.half[i]!) - (i + 1) * pitch + 2}px`,
        };
        return (
          <button key={i} {...button} style={out as CSSProperties} className={[button.className, i === rest && 'is-now', i === picked && 'is-picked'].filter(Boolean).join(' ')}>
            <span className="bar-track">
              <span className={column} style={{ height: `${share * 100}%` }}>
                <b className="bar-value">
                  <span>{short}</span>
                  {isWide && <span className="is-long">{amount}</span>}
                </b>
                {value > 0 && layers.map((layer, k) => layer > 0 && <i key={k} className={`bar-tone is-${k + 1}`} style={{ flexGrow: layer / value }} />)}
              </span>
            </span>
            <span className="bar-day">{row.shown[i] && <span style={isTight ? { maxWidth: width, translate: `${row.middles[i]! - centerOf(i)}px` } : undefined}>{name}</span>}</span>
          </button>
        );
      })}
    </div>
  );
}
