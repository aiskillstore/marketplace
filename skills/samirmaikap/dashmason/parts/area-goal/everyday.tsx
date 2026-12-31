'use client';

import { useMemo, useState } from 'react';
import type { CSSProperties, PointerEvent, ReactNode } from 'react';
import { fix, places, widthOf } from './drawing';
import { Card, Figure, Steady, useAreaGoal, walk } from './shared';
import type { AreaGoalProps } from './shared';
import './everyday.css';

/** Soft, Sheet and Two-tone: one month is always in front, the newest one at first, and you point at a day. */
export function useEveryday(props: AreaGoalProps, isFromZero = false) {
  const chart = useAreaGoal(props, 260);
  const { days, groups, whole, count, plain, say } = chart;
  const [picked, pick] = useState<number | null>(null);
  const [pressed, press] = useState<number | null>(null);
  const place = useMemo(() => places(days.map(({ value }) => value), props.goal, isFromZero), [days, props.goal, isFromZero]);
  const front = pressed !== null && pressed < groups.length ? pressed : groups.length - 1;
  const at = picked !== null && picked < days.length ? picked : null;
  const isOnly = groups.length < 2;

  const ofDay = (i: number) => {
    const { value, isOver, amount, gap, when } = days[i]!;
    return { figure: amount, story: value === null ? when : say(isOver ? 'dayOver' : 'dayUnder', { when, amount: gap }) };
  };
  const ofGroup = (i: number) => {
    const { name, over } = groups[i]!;
    const all = count(whole.over + whole.under);
    return { figure: count(over), story: isOnly ? say('frontOnly', { count: all }) : say('front', { group: name, all: plain(whole.over), count: all }) };
  };
  return { ...chart, place, front, press, isOnly, at, pick, ofDay, ofGroup };
}

export type Everyday = ReturnType<typeof useEveryday>;

/** The card, with its title and the goal beside it. */
export function EverydayCard({ chart, className, children }: { chart: Everyday; className: string; children: ReactNode }) {
  return (
    <Card chart={chart} className={`area-goal-everyday ${className}`}>
      <header className="area-goal-top">
        <h3 id={chart.id} className="area-goal-title">
          {chart.props.title}
        </h3>
        <p className="area-goal-line-name">{chart.say(chart.isEmpty ? 'empty' : 'goal')}</p>
      </header>
      {children}
    </Card>
  );
}

/** Soft and Sheet: a count of days, or the amount of one day, and a sentence about it. */
export function Lead({ chart, room }: { chart: Everyday; room: number }) {
  const { days, groups, front, at, ofDay, ofGroup } = chart;
  const all = useMemo(() => [...groups.map((_, i) => ofGroup(i)), ...days.map((_, i) => ofDay(i))], [days, groups]);
  if (chart.isEmpty) return null;
  const { figure, story } = at === null ? ofGroup(front) : ofDay(at);
  const widest = (texts: string[], size: number, isBold: boolean) => texts.reduce((most, text) => Math.max(most, widthOf(text, size, isBold)), 0);
  const isBeside = widest(all.map((one) => one.figure), 36, true) + 12 + widest(all.map((one) => one.story), 15, false) < room;
  return (
    <div className={`area-goal-lead${isBeside ? ' is-beside' : ''}`}>
      <Figure size={36} room={room}>
        {figure}
      </Figure>
      <Steady className="area-goal-story" texts={all.map((one) => one.story)}>
        {story}
      </Steady>
    </div>
  );
}

/** Some days of the drawing, above or below the goal. The path is the whole drawing: 10 wide for each day and 100 high. */
export function Slice({ path, from, length, of, side, goal }: { path: string; from: number; length: number; of?: { from: number; length: number }; side: 'over' | 'under'; goal: number }) {
  const [top, height] = side === 'over' ? [0, goal] : [goal, fix(100 - goal)];
  const box = of ?? { from, length };
  if (height <= 0) return null;
  return (
    <svg
      className={`area-goal-slice is-${side}`}
      viewBox={`${from * 10} ${top} ${length * 10} ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      style={{ left: `${fix(((from - box.from) / box.length) * 100)}%`, width: `${fix((length / box.length) * 100)}%`, top: `${top}%`, height: `${height}%` }}
    >
      <path d={path} />
    </svg>
  );
}

/** Both sides of the goal. */
export const Slices = (props: Omit<Parameters<typeof Slice>[0], 'side'>) => (
  <>
    <Slice {...props} side="over" />
    <Slice {...props} side="under" />
  </>
);

/** Soft and Two-tone: all days pale, the month in front in full colour, the goal across. */
export function Plot({ chart, path }: { chart: Everyday; path: string }) {
  const { days, groups, front, place, at, pick, isEmpty, props } = chart;
  const all = { from: 0, length: days.length };
  const move = ({ currentTarget, clientX }: PointerEvent<HTMLElement>) => {
    const { left, width } = currentTarget.getBoundingClientRect();
    if (width) pick(Math.max(0, Math.min(days.length - 1, Math.floor(((clientX - left) / width) * days.length))));
  };
  return (
    <div className="area-goal-plot" style={{ height: props.height }} onPointerMove={isEmpty ? undefined : move} onPointerLeave={({ currentTarget }) => leave(chart, currentTarget)}>
      {!isEmpty && (
        <>
          <div className="area-goal-all">
            <Slices path={path} {...all} goal={place.goal} />
          </div>
          <Slices path={path} from={groups[front]!.from} length={groups[front]!.length} of={all} goal={place.goal} />
        </>
      )}
      <i className="area-goal-line" style={{ top: `${isEmpty ? 25 : place.goal}%` }} />
      {at !== null && <i className="area-goal-guide" style={{ left: `${fix(((at + 0.5) / days.length) * 100)}%` }} />}
      <Slider chart={chart} />
    </div>
  );
}

/** The pointer goes. If the keys have the slider, its day stays. */
export function leave({ pick }: Everyday, area: HTMLElement) {
  const input = area.querySelector<HTMLInputElement>('input');
  pick(input?.matches(':focus-visible') ? Number(input.value) : null);
}

/** Lies over the drawing. The keys and a screen reader go from day to day with it. */
export function Slider({ chart, first = 0 }: { chart: Everyday; first?: number }) {
  const { days, at, pick, isEmpty, props } = chart;
  if (isEmpty) return null;
  const last = days.length - 1;
  const { spoken, value } = days[at ?? last]!;
  const { figure, story } = chart.ofDay(at ?? last);
  return (
    <input
      type="range"
      dir="ltr"
      min={first}
      max={last}
      step={1}
      value={at ?? last}
      aria-label={props.series.name}
      aria-valuetext={value === null ? `${spoken}: ${figure}` : `${spoken}: ${figure}. ${story}`}
      onChange={(event) => pick(Number(event.target.value))}
      onFocus={({ target }) => target.matches(':focus-visible') && pick(Number(target.value))}
      onBlur={() => pick(null)}
    />
  );
}

/** The months as buttons. A press brings one to the front. A single one has nothing to choose. */
export function Groups({ chart, from = 0, children }: { chart: Everyday; from?: number; children: (group: number) => ReactNode }) {
  const { groups, front, press, words, spoken, isOnly } = chart;
  if (isOnly) return null;
  return (
    <div className="area-goal-groups" role="group" aria-label={words.list} onKeyDown={walk}>
      {groups.map(({ length }, i) => i < from ? null : (
        <button
          key={i}
          type="button"
          data-group={i}
          className={`area-goal-group${i === front ? ' is-front' : ''}`}
          style={{ '--days': length } as CSSProperties}
          aria-label={spoken(i)}
          aria-pressed={i === front}
          onClick={() => press(i)}
        >
          {children(i)}
        </button>
      ))}
    </div>
  );
}
