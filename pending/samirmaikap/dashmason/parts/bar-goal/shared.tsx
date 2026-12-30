'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { readDays, readingOf } from './data';
import type { BarGoalProps, Day } from './data';
import { fix, shorten, widthOf } from './drawing';
import './shared.css';

export type { BarGoalLabels, BarGoalPoint, BarGoalProps, BarGoalSeries } from './data';

/** Until the width is known, and on the server, the smallest one a chart is made for. */
const smallest = 340;

/** A text with all that a drawing writes. Its width says how much wider your font is than Figtree. */
const sample = 'Goal +$1,234,567.89 −0 Sun Wed';

/** Everything the pieces below need: the days, their words, the room there is and the day somebody opened. */
export function useBarGoal(props: BarGoalProps) {
  const id = useId();
  const [card, setCard] = useState<HTMLElement | null>(null);
  const [{ width, stretch }, setRoom] = useState({ width: smallest, stretch: 1 });
  const [picked, pick] = useState<number | null>(null);
  const [stop, setStop] = useState<number | null>(null);

  useEffect(() => {
    if (!card) return;
    const measure = () => {
      const text = card.querySelector<SVGTextElement>('.bar-goal-sample text');
      // In a closed tab nothing has a size. The last one stays, so the chart is right in the moment the tab opens
      if (!card.offsetWidth) return;
      setRoom((was) => {
        const now = { width: card.offsetWidth, stretch: text ? Math.max(0.8, text.getComputedTextLength() / widthOf(sample, 100)) : 1 };
        return was.width === now.width && Math.abs(was.stretch - now.stretch) < 0.001 ? was : now;
      });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(card);
    // The font can come after the first drawing
    const { fonts } = card.ownerDocument;
    fonts.addEventListener('loadingdone', measure);
    return () => {
      observer.disconnect();
      fonts.removeEventListener('loadingdone', measure);
    };
  }, [card]);

  const data = useMemo(() => readDays(props), [props]);
  const { days, now } = data;
  const chosen = picked !== null && picked < days.length ? picked : null;
  const wide = useCallback((text: string, size: number) => widthOf(text, size) * stretch, [stretch]);

  return {
    ...data,
    props,
    id,
    setCard,
    width,
    wide,
    /** The day that is open, or null. */
    picked: chosen,
    pick: (i: number | null) => {
      pick(i);
      if (i !== null) setStop(i);
    },
    /** The day where Tab enters the drawing. */
    stop: Math.min(stop ?? now, days.length - 1),
  };
}

export type BarGoal = ReturnType<typeof useBarGoal>;

/** The day that an arrow key, Home or End leads to. After the last day comes the first. */
export const dayAfter = (key: string, i: number, count: number) =>
  ({ ArrowRight: (i + 1) % count, ArrowDown: (i + 1) % count, ArrowLeft: (i + count - 1) % count, ArrowUp: (i + count - 1) % count, Home: 0, End: count - 1 })[key];

/** How far each day is open, from 0 to 1. It takes 420 ms, and no time for a reader who asked for less movement. */
function useOpening(count: number, picked: number | null) {
  const [opened, setOpened] = useState<number[]>([]);
  const last = useRef<number[]>([]);

  useEffect(() => {
    const ends = Array.from({ length: count }, (_, i) => Number(i === picked));
    const from = ends.map((_, i) => last.current[i] ?? 0);
    const show = (part: number) => {
      last.current = ends.map((end, i) => from[i]! + (end - from[i]!) * part);
      setOpened(last.current);
    };
    if (ends.every((end, i) => end === from[i])) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return show(1);
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const time = Math.min(1, Math.max(0, now - start) / 420);
      show(1 - (1 - time) ** 3);
      if (time < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [count, picked]);

  return Array.from({ length: count }, (_, i) => opened[i] ?? 0);
}

/** On what a word lies: a deep shape, a light one, or the card. */
export type Ground = 'deep' | 'light' | 'card';

/** All a design needs to draw. Each length is counted from zero, and the goal stands on the same scale. */
export type Scene = {
  id: string;
  days: Day[];
  /** The names are dates, so they are never cut. */
  hasDates: boolean;
  /** The names, cut short where they are very long. */
  names: string[];
  goal: BarGoal['goal'];
  /** How far each day is open, from 0 to 1. */
  opened: number[];
  /** The width of the card. */
  width: number;
  /** The height the customer asked for. */
  height?: number;
  wide: BarGoal['wide'];
  /** What the words in the upper corners need. */
  headWidth: number;
  goalWidth: number;
};

export type Drawing = {
  /** Of the whole card. */
  height: number;
  shapes: ReactNode;
  words: ReactNode;
  /** Around the words of each day: here is the ring of the day that has the keys. */
  spots: { left: number; top: number; width: number; height: number; on: Ground }[];
  /** Where the goal stands in the head. Left out: the design writes it into a shape. */
  goalAt?: { x: number; top?: number; align: 'middle' | 'end' };
};

const headSize = { title: 17, figure: 34, line: 14 };

type CardProps = {
  chart: BarGoal;
  className: string;
  draw: (scene: Scene) => Drawing;
  /** The goal stands at the right of the figure, so both share the width. */
  isGoalBeside?: boolean;
};

/** The card of the three drawings: the words above, the drawing, and one button for each day. */
export function Card({ chart, className, draw, isGoalBeside }: CardProps) {
  const { days, hasDates, goal, rest, picked, pick, stop, width, wide, id, props, empty } = chart;
  const opened = useOpening(days.length, picked);

  const readings = [rest, ...days.map(readingOf)];
  const figureWidth = (text: string) => wide(text, headSize.figure) - 0.02 * headSize.figure * text.length;
  const longest = Math.max(...readings.map(({ figure }) => figureWidth(figure)));
  // The figure gets smaller when it has no room, measured with the longest one, so that no press changes its size
  const sizeBeside = (text: string) => {
    const goalWidth = Math.max(wide(goal.label, 14), wide(text, 20));
    return { text, goalWidth, size: Math.min(1, (width - 48 - (isGoalBeside ? goalWidth + 16 : 0)) / longest) };
  };
  const long = sizeBeside(goal.round);
  const head = long.size < 0.75 ? sizeBeside(goal.brief) : long;
  const headWidth = Math.max(...readings.map(({ title, figure, line }, i) => Math.max(wide(title, headSize.title), figureWidth(figure) * head.size, i ? wide(line, headSize.line) : 0)));

  const names = days.map(({ name }) => shorten(name, Math.max(76, width * 0.24), (text) => wide(text, 14)));
  const drawing = days.length ? draw({ id, days, hasDates, names, goal, opened, width, height: props.height, wide, headWidth, goalWidth: head.goalWidth }) : undefined;
  const { title, shortTitle, figure, line, brief } = picked === null ? rest : readingOf(days[picked]!);
  const { goalAt } = drawing ?? {};
  const isMiddle = goalAt?.align === 'middle';
  // The goal in the upper right corner shares its height with the title
  const titleRoom = goalAt && !goalAt.top ? goalAt.x - head.goalWidth / (isMiddle ? 2 : 1) - 36 : width - 48;
  const lineRoom = isMiddle ? titleRoom : width - 48;

  const onClick = ({ target }: MouseEvent) => {
    const day = (target as Element).closest('[data-day]')?.getAttribute('data-day');
    if (day) pick(Number(day) === picked ? null : Number(day));
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape') return pick(null);
    const to = dayAfter(event.key, stop, days.length);
    if (to === undefined) return;
    event.preventDefault();
    pick(to);
    event.currentTarget.querySelectorAll('button')[to]!.focus();
  };

  return (
    <section ref={chart.setCard} className={`bar-goal bar-goal-card ${className}`} aria-label={props.title}>
      <header className="bar-goal-head">
        <h3 className="bar-goal-title" style={{ maxWidth: fix(titleRoom) }}>
          {wide(title, headSize.title) > titleRoom ? shortTitle : title}
        </h3>
        <p className="bar-goal-figure" style={{ fontSize: fix(headSize.figure * (days.length ? head.size : 0.6)) }}>
          {figure}
        </p>
        <p className="bar-goal-line">{wide(line, headSize.line) > lineRoom ? brief : line}</p>
      </header>
      {goalAt && (
        <p className={`bar-goal-aim is-${goalAt.align}`} style={{ left: fix(goalAt.x), top: goalAt.top }}>
          {goal.label}
          <b>{head.text}</b>
        </p>
      )}
      {drawing ? (
        <div className="bar-goal-plot" role="group" dir="ltr" aria-label={`${props.title}, ${goal.label} ${goal.round}`} style={{ height: fix(drawing.height) }} onClick={onClick} onKeyDown={onKeyDown}>
          <svg aria-hidden="true">{drawing.shapes}</svg>
          <svg aria-hidden="true">{drawing.words}</svg>
          {days.map(({ spoken }, i) => {
            const { on, left, top, width, height } = drawing.spots[i]!;
            const style = { left: fix(left), top: fix(top), width: fix(width), height: fix(height) };
            return <button key={i} type="button" data-day={i} className={`is-on-${on}`} style={style} aria-label={spoken} aria-pressed={i === picked} tabIndex={i === stop ? 0 : -1} />;
          })}
        </div>
      ) : (
        <div className="bar-goal-plot" style={{ height: props.height ?? 200 }} role="note" aria-label={empty} />
      )}
      <Sample />
    </section>
  );
}

/** Out of sight, to measure your font. */
export const Sample = () => (
  <svg className="bar-goal-sample" aria-hidden="true">
    <text>{sample}</text>
  </svg>
);

type WordProps = { x: number; y: number; size: number; weight?: number; on?: Ground; align?: 'start' | 'middle' | 'end'; opacity?: number; isTight?: boolean; children: string };

export const Word = ({ x, y, size, weight = 600, on = 'card', align = 'start', opacity, isTight, children }: WordProps) => (
  <text className={`is-on-${on}`} x={fix(x)} y={fix(y)} textAnchor={align} style={{ fontSize: fix(size), fontWeight: weight, opacity, letterSpacing: isTight ? '-0.02em' : undefined } as CSSProperties}>
    {children}
  </text>
);

/** A soft shadow as an SVG filter, because Safari leaves out what CSS does to a part of a drawing. `blur` and `strength` are those of the shadow. */
export const Shadow = ({ id, down = 0, blur, strength }: { id: string; down?: number; blur: number; strength: number }) => (
  <filter id={id} filterUnits="userSpaceOnUse" x="-10%" y="-10%" width="120%" height="120%" colorInterpolationFilters="sRGB">
    <feDropShadow className="bar-goal-shadow" dx="0" dy={fix(down)} stdDeviation={fix(blur)} floodOpacity={strength} />
  </filter>
);
