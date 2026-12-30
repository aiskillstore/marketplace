'use client';

import { useMemo } from 'react';
import { body } from './drawing';
import { EverydayCard, Groups, Plot, useEveryday } from './everyday';
import { Figure, Steady } from './shared';
import type { AreaGoalProps } from './shared';
import './two-tone.css';

/** Two-tone: two blocks of colour. Deep is all that is over the goal, light is all that is under it. */
export function GoalTwoTone(props: AreaGoalProps) {
  const chart = useEveryday(props);
  const { days, groups, place, front, at, count, plain, say, isOnly, isEmpty, width } = chart;
  const path = useMemo(() => body(place.days, place.goal), [place]);
  /** The names over the two figures: of a month, and of a day. */
  const ofGroup = (name: string) => [say(isOnly ? 'blockOverOnly' : 'blockOver', { group: name }), say(isOnly ? 'blockUnderOnly' : 'blockUnder', { group: name })];
  const names = useMemo(() => {
    const all = groups.map(({ name }) => ofGroup(name));
    return [[...all.map(([over]) => over!), ...days.map(({ when }) => when)], [...all.map(([, under]) => under!), say('blockOverBy'), say('blockUnderBy')]];
  }, [groups, days]);
  const group = groups[front];
  const day = at === null ? undefined : days[at]!;
  const blocks = day
    ? [
        [day.when, day.amount],
        [say(day.isOver ? 'blockOverBy' : 'blockUnderBy'), day.gap || '–'],
      ]
    : group && [group.over, group.under].map((days, i) => [ofGroup(group.name)[i]!, count(days)]);
  // Half of the card for each block, less the gap and the padding of the CSS
  const room = (width - 3) / 2 - (width > 440 ? 36 : 24);
  return (
    <EverydayCard chart={chart} className="area-goal-two-tone">
      <div ref={chart.setBox}>
        {!isEmpty && blocks && (
          <div className="area-goal-pair">
            {blocks.map(([name, figure], i) => (
              <div key={i}>
                <Steady className="area-goal-name" texts={names[i]!}>
                  {name!}
                </Steady>
                <Figure size={36} room={room} beside={blocks[1 - i]![1]}>
                  {figure!}
                </Figure>
              </div>
            ))}
          </div>
        )}
        <Plot chart={chart} path={path} />
        <Groups chart={chart}>
          {(i) => (
            <>
              {groups[i]!.name} <b>{plain(groups[i]!.over)}</b>
            </>
          )}
        </Groups>
      </div>
    </EverydayCard>
  );
}
