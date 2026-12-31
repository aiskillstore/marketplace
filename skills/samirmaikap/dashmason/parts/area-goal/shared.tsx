'use client';

import { useEffect, useId, useMemo, useState } from 'react';
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react';
import { fill, readGoal } from './data';
import type { AreaGoalProps, GoalLabels } from './data';
import { sizeFor, widthOf } from './drawing';
import './shared.css';

export type { AreaGoalProps, GoalLabels, GoalPoint } from './data';

/** Everything the designs need: the days, the months, their words, and the room there is. */
export function useAreaGoal(props: AreaGoalProps, smallest: number) {
  const id = useId();
  const [box, setBox] = useState<HTMLElement | null>(null);
  // Until the width is known, and on the server, the smallest one a chart is made for
  const [width, setWidth] = useState(smallest);

  useEffect(() => {
    if (!box) return;
    const observer = new ResizeObserver(() => {
      // In a closed tab nothing has a size. The last one stays, so the chart is right in the moment the tab opens
      if (box.offsetWidth) setWidth(box.offsetWidth);
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [box]);

  const data = useMemo(() => readGoal(props), [props]);
  const say = (label: keyof GoalLabels, words: Record<string, string> = {}) => fill(data.words[label], { goal: data.goalText, ...words });
  return {
    ...data,
    props,
    id,
    setBox,
    width,
    say,
    /** What a screen reader says of a month. */
    spoken: (group: number) => {
      const { name, over, under } = data.groups[group]!;
      return say('spoken', { group: name, over: data.plain(over), count: data.count(over + under) });
    },
  };
}

export type AreaGoal = ReturnType<typeof useAreaGoal>;

export function Card({ chart, className, children }: { chart: AreaGoal; className: string; children: ReactNode }) {
  return (
    <section className={`area-goal ${className}`} aria-labelledby={chart.id}>
      <div className="area-goal-card">{children}</div>
    </section>
  );
}

/** Words that change. The longest ones lie invisible underneath, so nothing jumps. */
export function Steady({ className, texts, children }: { className: string; texts: string[]; children: string }) {
  // Which one is longest is only known roughly, so a few of them hold the room
  const longest = useMemo(() => [...new Set(texts)].sort((a, b) => widthOf(b, 1) - widthOf(a, 1)).slice(0, 3), [texts]);
  return (
    <p className={`area-goal-steady ${className}`}>
      <span>{children}</span>
      {longest.map((text) => (
        <span key={text} aria-hidden="true">
          {text}
        </span>
      ))}
    </p>
  );
}

/** Large type in one line. It gets smaller where the card is too narrow for it, or for the figure `beside` it. */
export function Figure({ children, size, room, beside = '' }: { children: string; size: number; room: number; beside?: string }) {
  const fits = Math.min(sizeFor(children, size, room), sizeFor(beside, size, room));
  return (
    <p className="area-goal-figure" style={{ '--size': `${fits}px` } as CSSProperties}>
      {children}
    </p>
  );
}

/** The head of Cluster and Ledge. `day` stands in the place of the title while one day is shown. */
export function Head({ chart, day, figure, story, stories }: { chart: AreaGoal; day?: string; figure: string; story: string; stories: string[] }) {
  return (
    <header className="area-goal-head">
      <div className="area-goal-steady">
        <h3 id={chart.id} className="area-goal-title" style={{ visibility: day ? 'hidden' : undefined }}>
          {chart.props.title}
        </h3>
        {day && (
          <p className="area-goal-title" aria-hidden="true">
            {day}
          </p>
        )}
      </div>
      <Figure size={38} room={chart.width - 56}>
        {figure}
      </Figure>
      <Steady className="area-goal-story" texts={stories}>
        {story}
      </Steady>
    </header>
  );
}

/** Without a single number there is nothing to draw. */
export function Empty({ chart, className }: { chart: AreaGoal; className: string }) {
  return (
    <Card chart={chart} className={className}>
      <header className="area-goal-head is-empty">
        <h3 id={chart.id} className="area-goal-title">
          {chart.props.title}
        </h3>
        <p className="area-goal-story">{chart.say('empty')}</p>
      </header>
    </Card>
  );
}

/** Arrow keys, Home and End go from month to month. Every month is also a stop of Tab. */
export function walk(event: KeyboardEvent<HTMLElement>) {
  const buttons = [...event.currentTarget.querySelectorAll('button')];
  const i = buttons.findIndex((button) => button === event.target);
  const to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: buttons.length - 1 }[event.key];
  if (i < 0 || to === undefined) return;
  event.preventDefault();
  buttons[(to + buttons.length) % buttons.length]!.focus();
}
