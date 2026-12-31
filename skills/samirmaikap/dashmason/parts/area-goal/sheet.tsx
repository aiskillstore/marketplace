'use client';

import { useMemo } from 'react';
import type { PointerEvent } from 'react';
import { bars, fix, widthOf } from './drawing';
import { EverydayCard, Groups, Lead, Slices, Slider, leave, useEveryday } from './everyday';
import type { AreaGoalProps } from './shared';
import './sheet.css';

/** The smallest width a month can be pressed at. */
const LEAST = 32;

/** Sheet: each day stands up from the goal or hangs down from it. The month you press comes forward. */
export function GoalSheet(props: AreaGoalProps) {
  const chart = useEveryday(props);
  const { days, groups, place, at, pick, count, plain, say, isOnly, isEmpty, width } = chart;
  const path = useMemo(() => bars(days.map(({ isOver }, i) => ({ y: place.days[i]!, isOver })), place.goal), [days, place]);
  // Where not all months have room, the last ones are drawn
  const skipped = Math.max(0, groups.length - Math.floor((width - 3) / LEAST));
  const first = groups[skipped]?.from ?? 0;

  const move = ({ currentTarget, target, clientX }: PointerEvent<HTMLElement>) => {
    const own = (target as HTMLElement).closest('[data-own]') ?? (target as HTMLElement).closest('[data-group]')?.querySelector('[data-own]') ?? currentTarget.querySelector('[data-own]');
    const group = groups[Number(own?.getAttribute('data-own'))];
    const box = own?.getBoundingClientRect();
    if (group && box?.width) pick(group.from + Math.max(0, Math.min(group.length - 1, Math.floor(((clientX - box.left) / box.width) * group.length))));
  };
  const drawing = (i: number) => {
    const { from, length } = groups[i]!;
    const isHere = at !== null && at >= from && at < from + length;
    return (
      <span className="area-goal-own" data-own={i} style={{ height: props.height }}>
        <Slices path={path} from={from} length={length} goal={place.goal} />
        <i className="area-goal-line" style={{ top: `${place.goal}%` }} />
        {isHere && <i className="area-goal-guide" style={{ left: `${fix(((at - from + 0.5) / length) * 100)}%` }} />}
      </span>
    );
  };
  /** The words under a month, as large as its column allows. Where there is no room at all, the sentence above still names it. */
  const word = (text: string, i: number, sizes: number[], isBold = false) => {
    const room = Math.max(LEAST, ((width - 3) * groups[i]!.length) / Math.max(1, days.length - first)) - 6;
    const size = sizes.find((size) => widthOf(text, size, isBold) <= room);
    return size && <span style={{ fontSize: size, fontWeight: isBold ? 700 : undefined }}>{text}</span>;
  };

  return (
    <EverydayCard chart={chart} className="area-goal-sheet">
      <div ref={chart.setBox}>
        <Lead chart={chart} room={width} />
        <div className={`area-goal-plot${isOnly ? ' is-only' : ''}`} onPointerMove={isEmpty ? undefined : move} onPointerLeave={({ currentTarget }) => leave(chart, currentTarget)}>
          {isEmpty ? (
            <span className="area-goal-own" style={{ height: props.height }}>
              <i className="area-goal-line" style={{ top: '25%' }} />
            </span>
          ) : isOnly ? (
            drawing(0)
          ) : (
            <Groups chart={chart} from={skipped}>
              {(i) => (
                <>
                  {drawing(i)}
                  <span className="area-goal-name">{word(groups[i]!.name, i, [15, 14, 13]) || word(groups[i]!.short, i, [15, 14, 13])}</span>
                  <span className="area-goal-tally">{word(plain(groups[i]!.over), i, [20, 18, 16, 13], true)}</span>
                </>
              )}
            </Groups>
          )}
          <Slider chart={chart} first={first} />
        </div>
        {skipped > 0 && <p className="area-goal-note">{say('cut', { count: count(days.length - first) })}</p>}
      </div>
    </EverydayCard>
  );
}
