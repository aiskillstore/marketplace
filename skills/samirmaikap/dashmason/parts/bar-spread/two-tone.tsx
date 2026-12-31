'use client';

import { fix, widest, widthOf } from './drawing';
import { EverydayCard, countsIn } from './everyday';
import type { BarSpreadProps } from './everyday';
import { buttonOf, useBarSpread, widestRange } from './shared';
import './two-tone.css';

/** Two-tone: every group has its sizes in a block of colour, joined to a bar as long as what it holds. */
export function BarSpreadTwoTone(props: BarSpreadProps) {
  const chart = useBarSpread(props);
  const { groups, at, top, width, total, rangeOf, writeSize, setPlot } = chart;
  const count = Math.max(1, groups.length);
  const gap = count > 12 ? 3 : 5;
  const row = props.height ? Math.max(24, (props.height + gap) / count - gap) : count > 12 ? 26 : 36;
  const height = props.height ?? (groups.length ? count * (row + gap) - gap : 256);

  const pad = width < 440 ? 18 : 24;
  const names = writeSize.map((write) => groups.map((_, i) => rangeOf(i, write)));
  const written = names.find((all) => widest(all, 15) + pad <= width * 0.46) ?? names.at(-1)!;
  const side = Math.min(widest(written, 15) + pad, width * 0.5);
  const counts = countsIn(chart, width * 0.2);
  const longest = Math.max(0, ...counts.map((one) => (one ? widthOf(one.text, one.size) : 0)));
  const long = Math.max(20, width - side - longest - 14);
  const group = groups[at];
  return (
    <EverydayCard chart={chart} name="two-tone" height={height}>
      {group && (
        <p className="bar-spread-pair" style={widestRange(chart)}>
          <b className="bar-spread-range">{group.range}</b>
          <span className="bar-spread-share">{group.share}</span>
        </p>
      )}
      <div ref={setPlot} className="bar-spread-plot bar-spread-rows" style={{ minHeight: height, gap }} role="group" dir="ltr" aria-label={`${props.title}, ${total}`}>
        {groups.map(({ value, size }, i) => (
          <button key={i} className={`bar-spread-row${i === at ? ' is-on' : ''}`} style={{ height: fix(row) }} {...buttonOf(chart, i, true)}>
            <span className="bar-spread-name" style={{ width: fix(side), paddingInline: pad / 2 }}>
              {written[i]}
            </span>
            <span className={`bar-spread-bar${size ? '' : value === null ? ' is-missing' : ' is-nothing'}`} data-group={i} style={{ width: fix((size / top) * long) }} />
            {counts[i] && (
              <b className="bar-spread-count" style={{ fontSize: counts[i].size }}>
                {counts[i].text}
              </b>
            )}
          </button>
        ))}
      </div>
    </EverydayCard>
  );
}
