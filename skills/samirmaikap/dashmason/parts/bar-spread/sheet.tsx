'use client';

import { clamp, fix, widthOf } from './drawing';
import { Columns, EverydayCard, ownCount } from './everyday';
import type { BarSpreadProps } from './everyday';
import { useBarSpread } from './shared';
import './sheet.css';

/** How far the foot may pass the side of the sheet. */
const over = 10;
/** What a count leaves free in its column, so the light blue stem beside it does not reach it. */
const free = 6;

/** Sheet: the chosen group comes forward in light blue and stands on its sizes. */
export function BarSpreadSheet(props: BarSpreadProps) {
  const chart = useBarSpread(props);
  const { groups, at, width, writeSize, rangeOf } = chart;
  const height = props.height ?? 256;
  const group = groups[at];

  // Pixels from the left side of the columns. The sheet reaches `side` farther
  const side = width < 440 ? 8 : 16;
  const most = width + 2 * (side + over);
  const keepIn = (left: number, wide: number) => clamp(-side - over, left, width + side + over - wide);
  const pitch = width / Math.max(1, groups.length);
  const stem = Math.max(pitch + 6, group ? ownCount(chart, pitch - free) + 10 : 0);
  const x = keepIn((at + 0.5) * pitch - stem / 2, stem);
  const footOf = (text: string) => Math.max(stem, widthOf(text, 18) + 32);
  const name = group ? [group.range, rangeOf(at, writeSize[1])].find((text, i) => i === 1 || footOf(text) <= most)! : '';
  const foot = Math.min(most, footOf(name));
  const left = keepIn(x + stem / 2 - foot / 2, foot);
  // Where the stem stands at the end of the foot, that corner is not round
  const corners = `${fix(clamp(0, x - left, 14))}px ${fix(clamp(0, left + foot - x - stem, 14))}px 14px 14px`;
  return (
    <EverydayCard chart={chart} name="sheet" height={height} aside={group?.share}>
      <div className="bar-spread-frame" style={{ padding: `14px ${side}px 12px` }}>
        <Columns chart={chart} height={height} gap={2} free={free} taken={[left, left + foot]}>
          <div className="bar-spread-stem" style={{ left: fix(x), width: fix(stem) }} />
          <b className="bar-spread-foot" aria-hidden="true" style={{ left: fix(left), width: fix(foot), borderRadius: corners }}>
            {name}
          </b>
        </Columns>
      </div>
    </EverydayCard>
  );
}
