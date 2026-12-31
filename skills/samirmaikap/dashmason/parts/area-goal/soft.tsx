'use client';

import { useMemo } from 'react';
import { body } from './drawing';
import { EverydayCard, Groups, Lead, Plot, useEveryday } from './everyday';
import type { AreaGoalProps } from './shared';
import './soft.css';

/** Soft: a soft body that stands on zero. What rises over the goal turns deep, month by month. */
export function GoalSoft(props: AreaGoalProps) {
  const chart = useEveryday(props, true);
  const { groups, place, count, plain, say, isOnly } = chart;
  const path = useMemo(() => body(place.days, 100), [place]);
  return (
    <EverydayCard chart={chart} className="area-goal-soft">
      <div ref={chart.setBox}>
        <Lead chart={chart} room={chart.width} />
        <div className={`area-goal-halves${isOnly ? '' : groups.length > 4 ? ' has-many' : ' has-few'}`}>
          <div className="area-goal-block">
            <Plot chart={chart} path={path} />
          </div>
          <Groups chart={chart}>
            {(i) => (
              <>
                <b className="area-goal-sign">{plain(groups[i]!.over)}</b>
                <span className="area-goal-name">
                  {groups[i]!.name}
                  <small>{say('of', { count: count(groups[i]!.over + groups[i]!.under) })}</small>
                </span>
              </>
            )}
          </Groups>
        </div>
      </div>
    </EverydayCard>
  );
}
