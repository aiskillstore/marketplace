'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { readEntries } from './data';
import type { BarUpDownProps, Entry } from './data';
import { fix, shorten, widthOf } from './drawing';
import './shared.css';

export type { BarUpDownLabels, BarUpDownPoint, BarUpDownProps, BarUpDownSeries } from './data';

/** Until the width is known, and on the server, the smallest one a chart is made for. */
const smallest = 340;

/** A text with all that a drawing writes. Its width says how much wider your font is than Figtree. */
const sample = 'Dec −$1,234,567.89 Jan 0 May Won';

/** Everything the pieces below need: the entries, their words, the room there is and the one that is chosen. */
export function useBarUpDown(props: BarUpDownProps) {
  const id = useId();
  const [card, setCard] = useState<HTMLElement | null>(null);
  const [{ width, stretch }, setRoom] = useState({ width: smallest, stretch: 1 });
  const [picked, pick] = useState<number | null>(null);

  useEffect(() => {
    if (!card) return;
    const measure = () => {
      const text = card.querySelector<SVGTextElement>('.bar-up-down-sample text');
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

  const data = useMemo(() => readEntries(props), [props]);
  const { entries, home } = data;
  const wide = useCallback((text: string, size: number) => widthOf(text, size) * stretch, [stretch]);

  return {
    ...data,
    props,
    id,
    setCard,
    width,
    wide,
    /** One is always chosen. null leads back to the first choice. */
    chosen: picked !== null && picked < entries.length ? picked : home,
    pick,
  };
}

export type BarUpDown = ReturnType<typeof useBarUpDown>;

/** The entry that an arrow key, Home or End leads to. After the last one comes the first. */
export const entryAfter = (key: string, i: number, count: number) =>
  ({ ArrowRight: (i + 1) % count, ArrowDown: (i + 1) % count, ArrowLeft: (i + count - 1) % count, ArrowUp: (i + count - 1) % count, Home: 0, End: count - 1 })[key];

/** How far each entry is chosen, from 0 to 1. It takes 420 ms, and no time for a reader who asked for less movement. */
function useChoice(count: number, chosen: number) {
  const [shown, setShown] = useState<number[]>();
  const last = useRef<number[]>(undefined);

  useEffect(() => {
    const ends = Array.from({ length: count }, (_, i) => Number(i === chosen));
    // New numbers, such as another year, do not move
    const from = last.current?.length === count ? last.current : ends;
    const show = (part: number) => {
      last.current = ends.map((end, i) => from[i]! + (end - from[i]!) * part);
      setShown(last.current);
    };
    if (ends.every((end, i) => end === from[i]) || matchMedia('(prefers-reduced-motion: reduce)').matches) return show(1);
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const time = Math.min(1, Math.max(0, now - start) / 420);
      show(1 - (1 - time) ** 3);
      if (time < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [count, chosen]);

  return Array.from({ length: count }, (_, i) => (shown?.length === count ? shown[i]! : Number(i === chosen)));
}

/** On what a word lies: a deep shape, a light one, the card, or the card but quiet. */
export type Ground = 'deep' | 'light' | 'card' | 'quiet';

/** All a design needs to draw. Won and lost are counted from zero, on one scale. */
export type Scene = {
  id: string;
  entries: Entry[];
  best: number;
  worst: number;
  /** The names, cut short where they are very long. Dates are never cut. */
  names: string[];
  /** Which names have room when each has `pitch` pixels. The chosen one is always among them. */
  isNamed: (pitch: number) => (i: number) => boolean;
  chosen: number;
  /** How far each one is chosen, from 0 to 1. */
  choice: number[];
  /** The width of the card, and what stays free at its sides. */
  width: number;
  pad: number;
  /** The height the customer asked for. */
  height?: number;
  wide: BarUpDown['wide'];
  /** How wide the longest figure is at a size of 1. */
  figureLength: number;
  /** How wide the longest line under the figure is, and how wide without 'this month'. */
  lineWidth: number;
  dateWidth: number;
};

export type Drawing = {
  /** Of the whole card. */
  height: number;
  shapes: ReactNode;
  words: ReactNode;
  /** Around the name of each entry: here is the ring of the one that has the keys. */
  spots: { left: number; top: number; width: number; height: number }[];
  /** The figure and the line under it. `y` is the middle of the figure. */
  figure: { x: number; y: number; size: number; align: 'start' | 'middle' | 'end'; lineRoom: number };
};

export const nameSize = 13;
/** The large figure where nothing is in its way. */
export const figureSize = 38;

/** The card of the three drawings: the words, the drawing, and one button for each entry. */
export function Card({ chart, className, draw }: { chart: BarUpDown; className: string; draw: (scene: Scene) => Drawing }) {
  const { entries, hasDates, best, worst, chosen, pick, width, wide, id, props, empty } = chart;
  const count = entries.length;
  const choice = useChoice(count, chosen);
  const pad = width < 400 ? 20 : 28;

  const names = entries.map(({ name }) => (hasDates ? name : shorten(name, Math.max(52, width * 0.15), (text) => wide(text, nameSize))));
  const nameWidth = Math.max(...names.map((name) => wide(name, nameSize)));
  const isNamed = (pitch: number) => {
    const step = Math.max(1, Math.ceil((nameWidth + 7) / pitch));
    return (i: number) => i === chosen || ((count - 1 - i) % step === 0 && Math.abs(i - chosen) >= step);
  };
  const figureLength = Math.max(...entries.map(({ amount }) => wide(amount.exact, 1) - 0.02 * amount.exact.length));
  const [lineWidth, dateWidth] = (['when', 'date'] as const).map((line) => Math.max(...entries.map((entry) => wide(entry[line], 15)))) as [number, number];
  const drawing = count ? draw({ id, entries, best, worst, names, isNamed, chosen, choice, width, pad, height: props.height, wide, figureLength, lineWidth, dateWidth }) : undefined;

  const { figure } = drawing ?? {};
  const entry = entries[chosen];
  // In a small ring the name of a month has to do
  const lines = entry ? [entry.when, entry.date, ...(hasDates ? [entry.name] : [])] : [];
  const line = figure && (lines.find((text) => wide(text, 15) <= figure.lineRoom) ?? shorten(lines.at(-1)!, figure.lineRoom, (text) => wide(text, 15)));

  const onClick = ({ target }: MouseEvent) => {
    const at = (target as Element).closest('[data-entry]')?.getAttribute('data-entry');
    if (at) pick(Number(at));
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const to = event.key === 'Escape' ? chart.home : entryAfter(event.key, chosen, count);
    if (to === undefined) return;
    event.preventDefault();
    pick(event.key === 'Escape' ? null : to);
    event.currentTarget.querySelectorAll('button')[to]!.focus();
  };

  return (
    <section ref={chart.setCard} className={`bar-up-down bar-up-down-card ${className}`} aria-label={props.title}>
      <h3 className="bar-up-down-title" style={{ left: pad, maxWidth: width - 2 * pad }}>
        {props.title}
      </h3>
      <p className={`bar-up-down-figure is-${figure?.align ?? 'start'}`} style={{ left: fix(figure?.x ?? pad), top: fix(figure?.y ?? 72), fontSize: fix(figure?.size ?? 24) }}>
        {entry?.amount.exact ?? empty}
      </p>
      {figure && (
        <p className={`bar-up-down-line is-${figure.align}`} style={{ left: fix(figure.x), top: fix(figure.y + Math.max(25, figure.size * 0.84)) }}>
          {line}
        </p>
      )}
      {drawing ? (
        <div className="bar-up-down-plot" role="group" dir="ltr" aria-label={props.title} style={{ height: fix(drawing.height) }} onClick={onClick} onKeyDown={onKeyDown}>
          <svg aria-hidden="true">{drawing.shapes}</svg>
          <svg aria-hidden="true">{drawing.words}</svg>
          {entries.map(({ spoken }, i) => {
            const { left, top, width, height } = drawing.spots[i]!;
            const style = { left: fix(left), top: fix(top), width: fix(width), height: fix(height) };
            return <button key={i} type="button" data-entry={i} className={i === chosen ? 'is-on-light' : 'is-on-deep'} style={style} aria-label={spoken} aria-pressed={i === chosen} tabIndex={i === chosen ? 0 : -1} />;
          })}
        </div>
      ) : (
        <div className="bar-up-down-plot" style={{ height: props.height ?? 200 }} role="note" aria-label={empty} />
      )}
      <Sample />
    </section>
  );
}

/** Out of sight, to measure your font. */
export const Sample = () => (
  <svg className="bar-up-down-sample" aria-hidden="true">
    <text>{sample}</text>
  </svg>
);

/** The colour of a bar: lost, or won in one of four blues. The chosen one turns to the light blue. */
export function colourOf({ value, tone }: Entry, choice: number) {
  if (value < 0) return 'var(--lost)';
  return choice > 0 ? `color-mix(in oklab, var(--here) ${fix(choice * 100)}%, ${blues[tone]})` : blues[tone];
}
const blues = { 1: 'var(--won-1)', 2: 'var(--won-2)', 3: 'var(--won-3)', 4: 'var(--won-4)' };

/** The light ground of a chosen name. */
export const groundOf = ({ value }: Entry) => (value < 0 ? 'var(--lost)' : 'var(--here)');

/** The longest ones first, so that a short bar never stands behind a long one. */
export const longestFirst = (entries: Entry[]) => entries.map((entry, i) => ({ entry, i })).sort((a, b) => Math.abs(b.entry.value) - Math.abs(a.entry.value));

type WordProps = { x: number; y: number; size?: number; weight?: number; on: Ground; align?: 'start' | 'middle' | 'end'; children: string };

/** A word. `y` is the middle of its letters. */
export const Word = ({ x, y, size = nameSize, weight = 600, on, align = 'middle', children }: WordProps) => (
  <text className={`is-on-${on}`} x={fix(x)} y={fix(y + size * 0.335)} textAnchor={align} style={{ fontSize: fix(size), fontWeight: weight } as CSSProperties}>
    {children}
  </text>
);

/** A soft shadow as an SVG filter, because Safari leaves out what CSS does to a part of a drawing. */
export const Shadow = ({ id, down = 0, blur }: { id: string; down?: number; blur: number }) => (
  <filter id={id} filterUnits="userSpaceOnUse" x="-10%" y="-10%" width="120%" height="120%" colorInterpolationFilters="sRGB">
    <feDropShadow className="bar-up-down-shadow" dx="0" dy={fix(down)} stdDeviation={fix(blur)} />
  </filter>
);
