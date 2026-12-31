'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { readSteps } from './data';
import type { FunnelProps, Run, Weight } from './data';
import { fix, sum, widthOf, wrap } from './drawing';
import './shared.css';

export type { FunnelItem, FunnelLabels, FunnelProps, Step } from './data';

/** Until the width is known, and on the server, the smallest one a chart is made for. */
const smallest = 340;

/** A text with all that a drawing writes. Its width says how much wider your font is than Figtree. */
const sample = 'Looked at a product −12,345,678 leave after 90% of visits';

/** Everything the pieces below need: the steps, their words, the room there is and the step in front. */
export function useFunnel(props: FunnelProps) {
  const { title, selected, defaultSelected = null, onSelect } = props;
  const id = useId();
  const [card, setCard] = useState<HTMLElement | null>(null);
  const [{ width, stretch }, setRoom] = useState({ width: smallest, stretch: 1 });
  const [own, setOwn] = useState(defaultSelected);

  useEffect(() => {
    if (!card) return;
    const measure = () => {
      const text = card.querySelector<SVGTextElement>('.funnel-sample text');
      // In a closed tab nothing has a size. The last one stays, so the chart is right in the moment the tab opens
      if (!card.offsetWidth) return;
      setRoom((was) => {
        const now = { width: card.offsetWidth, stretch: text ? Math.max(0.8, text.getComputedTextLength() / widthOf(sample, 100, 600)) : 1 };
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

  const data = useMemo(() => readSteps(props), [props]);
  const { steps, home } = data;
  const wide = useCallback((text: string, size: number, weight: Weight) => widthOf(text, size, weight) * stretch, [stretch]);
  const label = selected === undefined ? own : selected;
  const at = steps.findIndex((step) => step.label === label);

  return {
    ...data,
    title,
    id,
    setCard,
    width,
    /** What stays free at the sides of the card. */
    pad: width < 400 ? 20 : 28,
    wide,
    /** One step is always in front. */
    chosen: at < 0 ? home : at,
    /** Brings a step to the front. null leads back to the first choice. */
    pick: (i: number | null) => {
      const next = i === null ? null : steps[i]!.label;
      setOwn(next);
      if (next !== label) onSelect?.(next);
    },
  };
}

export type Funnel = ReturnType<typeof useFunnel>;

/** The step that an arrow key, Home or End leads to. After the last one comes the first. */
export const stepAfter = (key: string, i: number, count: number) =>
  ({ ArrowRight: (i + 1) % count, ArrowDown: (i + 1) % count, ArrowLeft: (i + count - 1) % count, ArrowUp: (i + count - 1) % count, Home: 0, End: count - 1 })[key];

/** How far each step is chosen, from 0 to 1. It takes 380 ms, and no time for a reader who asked for less movement. */
function useChoice(count: number, chosen: number) {
  const [shown, setShown] = useState<number[]>();
  const last = useRef<number[]>(undefined);

  useEffect(() => {
    const ends = Array.from({ length: count }, (_, i) => Number(i === chosen));
    // Other steps, such as those of another shop, do not move
    const from = last.current?.length === count ? last.current : ends;
    const show = (part: number) => {
      last.current = ends.map((end, i) => from[i]! + (end - from[i]!) * part);
      setShown(last.current);
    };
    if (ends.every((end, i) => end === from[i]) || matchMedia('(prefers-reduced-motion: reduce)').matches) return show(1);
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const time = Math.min(1, Math.max(0, now - start) / 380);
      show(1 - (1 - time) ** 3);
      if (time < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [count, chosen]);

  return Array.from({ length: count }, (_, i) => (shown?.length === count ? shown[i]! : Number(i === chosen)));
}

/** On what a word lies: a deep shape, a light one, the card, or the card but quiet. */
export type Ground = 'deep' | 'light' | 'card' | 'quiet';

/** All a design needs to draw. */
export type Scene = Funnel & {
  /** How far each step is chosen, from 0 to 1. */
  choice: number[];
};

export type Drawing = {
  /** Of the whole card. */
  height: number;
  title: { x: number; lines: string[]; on: Ground };
  shapes?: ReactNode;
  words: ReactNode;
  /** Around the words of each step: here is the ring of the one that has the keys. */
  spots: { left: number; top: number; width: number; height: number; on: Ground }[];
};

export const titleTop = 26;
export const titleLine = 19.5;

/** The title in as many lines as it needs. */
export function titleOf({ title, wide }: Pick<Funnel, 'title' | 'wide'>, room: number, rows = 3) {
  const { lines, width, isCut } = wrap([[title, 600]], room, 15, wide, rows);
  return { lines: lines.map((line) => line.map(([text]) => text).join('')), width, isCut, low: titleTop + titleLine * lines.length };
}

/** Nobody came: there is nothing to draw. */
function drawNothing(scene: Scene): Drawing {
  const { width, pad, empty } = scene;
  const { lines, low } = titleOf(scene, width - 2 * pad);
  return {
    height: low + 60,
    title: { x: pad, lines, on: 'card' },
    words: (
      <Line x={pad} y={low + 18} size={14} on="quiet">
        {[[empty, 500]]}
      </Line>
    ),
    spots: [],
  };
}

/** The card of the three drawings: the title, the drawing, and one button for each step. */
export function Card({ chart, className, draw }: { chart: Funnel; className: string; draw: (scene: Scene) => Drawing }) {
  const { steps, chosen, home, pick, title } = chart;
  const scene = { ...chart, choice: useChoice(steps.length, chosen) };
  const drawing = steps.length ? draw(scene) : drawNothing(scene);

  const onClick = ({ target }: MouseEvent) => {
    const at = (target as Element).closest('[data-step]')?.getAttribute('data-step');
    if (at) pick(Number(at));
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const to = event.key === 'Escape' ? home : stepAfter(event.key, chosen, steps.length);
    if (to === undefined) return;
    event.preventDefault();
    pick(event.key === 'Escape' ? null : to);
    event.currentTarget.querySelectorAll('button')[to]!.focus();
  };

  return (
    <section ref={chart.setCard} className={`funnel funnel-card ${className}`} aria-label={title}>
      <h3 className={`funnel-title is-on-${drawing.title.on}`} style={{ left: fix(drawing.title.x), top: titleTop }}>
        {drawing.title.lines.join('\n')}
      </h3>
      <div className="funnel-plot" role="group" aria-label={title} style={{ height: fix(drawing.height) }} onClick={onClick} onKeyDown={onKeyDown}>
        <svg aria-hidden="true">{drawing.shapes}</svg>
        <svg aria-hidden="true">{drawing.words}</svg>
        {drawing.spots.map(({ left, top, width, height, on }, i) => (
          <button
            key={i}
            type="button"
            data-step={i}
            className={`is-on-${on}`}
            style={{ left: fix(left), top: fix(top), width: fix(width), height: fix(height) }}
            aria-label={steps[i]!.spoken}
            aria-pressed={i === chosen}
            tabIndex={i === chosen ? 0 : -1}
          />
        ))}
      </div>
      <Sample />
    </section>
  );
}

/** Out of sight, to measure your font. */
export const Sample = () => (
  <svg className="funnel-sample" aria-hidden="true">
    <text>{sample}</text>
  </svg>
);

type LineProps = { x: number; y: number; size: number; on: Ground; align?: 'start' | 'middle'; children: Run[] };

/** One line of words. `y` is the middle of its letters. */
export const Line = ({ x, y, size, on, align = 'start', children }: LineProps) => (
  <text className={`is-on-${on}`} x={fix(x)} y={fix(y + size * 0.35)} textAnchor={align} style={{ fontSize: fix(size) }}>
    {children.map(([text, weight], i) => (
      <tspan key={i} style={{ fontWeight: weight }}>
        {text}
      </tspan>
    ))}
  </text>
);

/** Lines under each other. `top` is the middle of the first one. */
export const Lines = ({ lines, top, pitch, ...line }: Omit<LineProps, 'y' | 'children'> & { lines: Run[][]; top: number; pitch: number }) =>
  lines.map((runs, i) => (
    <Line key={i} {...line} y={top + pitch * i}>
      {runs}
    </Line>
  ));

/** Where a line of the head can stand. */
export type Place = { left: number; right: number; bottom: number };

const figureSize = 48;
const sentenceLine = 18.9;

/**
 * The title, the share in large and the sentence with it. All heights are counted for the step with the longest sentence,
 * so that no press moves the drawing under them.
 */
export function headOf(scene: Scene, x: number, room: number) {
  const { steps, chosen, wide } = scene;
  const title = titleOf(scene, room);
  const top = title.low;
  const sentences = steps.map(({ sentence }) => wrap(sentence, room, 14, wide, 4));
  const lowOf = (i: number) => top + 54.84 + sentenceLine * sentences[i]!.lines.length;
  const place = (width: number, bottom: number): Place => ({ left: x, right: x + width, bottom });
  const { share, count } = steps[chosen]!;

  return {
    title: { x, lines: title.lines, on: 'card' as const },
    /** Where the head ends. */
    low: Math.max(...steps.map((_, i) => lowOf(i) + 21)),
    /** Every line there can be, whichever step is chosen. */
    places: [
      place(title.width, top),
      ...steps.flatMap((step, i) => [
        place(wide(step.share, figureSize, 700), top + 49),
        place(sentences[i]!.width, lowOf(i)),
        place(wide(step.count, 13, 500), lowOf(i) + 17),
      ]),
    ],
    words: (
      <>
        <text className="funnel-figure is-on-card" x={fix(x)} y={fix(top + 43.72)} style={{ fontSize: figureSize }}>
          {share}
        </text>
        <Lines lines={sentences[chosen]!.lines} x={x} top={top + 63} pitch={sentenceLine} size={14} on="card" />
        <Line x={x} y={lowOf(chosen) + 10.6} size={13} on="quiet">
          {[[count, 500]]}
        </Line>
      </>
    ),
  };
}

/** What stands in the row for one step: its number, how many leave after it, and its colours with the room each of them gets. */
export type Cell = { value: string; loss?: string; tones: [colour: string, part: number][] };

/**
 * The row of steps under a drawing. It breaks into as few rows as the words allow. `cellOf` is asked for the numbers in full
 * first, and for short ones where there is no room.
 */
export function rowOf({ steps, choice, width, pad, wide }: Scene, top: number, cellOf: (i: number, length: 'exact' | 'brief') => Cell) {
  const count = steps.length;
  const left = pad - 14;
  const free = width - left - Math.min(10, left);
  // The first cell is a little wider, because its words begin where the title does
  const layOut = (columns: number, lines: number, length: 'exact' | 'brief', size: number) => {
    const pitch = free / (columns + 0.14);
    const cells = steps.map(({ label }, i) => {
      const room = pitch * (i % columns ? 1 : 1.14) - 17;
      const cell = cellOf(i, length);
      const name = wrap([[label, 500]], room, 13, wide, lines);
      const lossAt = wide(cell.value, size, 700) + 4;
      return { ...cell, name, lossAt, isWhole: !name.isCut && lossAt + (cell.loss ? wide(cell.loss, 13, 600) : -4) <= room };
    });
    return { columns, pitch, size, cells };
  };

  const sizes = [['exact', 24], ['exact', 20], ['brief', 24], ['brief', 20]] as const;
  const find = () => {
    let layout = layOut(1, 3, 'brief', 20);
    for (const rows of [3, 4, count])
      for (const lines of [2, 3])
        for (const [length, size] of sizes)
          for (let columns = count; columns >= count / rows; columns--) {
            layout = layOut(columns, lines, length, size);
            // Four and four, not five and three
            const even = Math.ceil(count / Math.ceil(count / columns));
            if (layout.cells.every(({ isWhole }) => isWhole)) return even < columns ? layOut(even, lines, length, size) : layout;
          }
    return layout;
  };
  const { columns, pitch, size, cells } = find();
  const height = Math.max(64.8 + 15.6 * Math.max(...cells.map(({ name }) => name.lines.length)), columns < count ? 0 : 96);
  const spots = steps.map((_, i): Drawing['spots'][number] => {
    const column = i % columns;
    return { left: left + (column ? pitch * (column + 0.14) : 0), top: top + Math.floor(i / columns) * height, width: pitch * (column ? 1 : 1.14), height, on: 'card' };
  });

  return {
    spots,
    low: top + Math.ceil(count / columns) * height,
    words: cells.map(({ value, loss, lossAt, tones, name }, i) => {
      const { left, top, width } = spots[i]!;
      const x = left + 14;
      const all = sum(tones.map(([, part]) => part));
      let next = x;
      return (
        <g key={i} data-step={i}>
          <rect className="funnel-chosen" x={fix(left)} y={fix(top)} width={fix(width)} height={fix(height)} rx={16} opacity={fix(choice[i]!)} />
          <Line x={x} y={top + 22.4} size={size} on="card">
            {[[value, 700]]}
          </Line>
          {loss && (
            <Line x={x + lossAt} y={top + 17.85 + size * 0.35} size={13} on="quiet">
              {[[loss, 600]]}
            </Line>
          )}
          {tones.map(([colour, part], k) => {
            const from = next;
            next += (28 * part) / all;
            return <rect key={k} x={fix(from)} y={fix(top + 39.8)} width={fix(next - from - (k < tones.length - 1 ? 2 : 0))} height={6} rx={3} style={{ fill: colour }} />;
          })}
          <Lines lines={name.lines} x={x} top={top + 60.6} pitch={15.6} size={13} on="card" />
        </g>
      );
    }),
  };
}

/** A soft shadow as an SVG filter, because Safari leaves out what CSS does to a part of a drawing. */
export const Shadow = ({ id, down = 0, blur, strength }: { id: string; down?: number; blur: number; strength: number }) => (
  <filter id={id} x="-20%" y="-20%" width="140%" height="150%">
    <feDropShadow dx="0" dy={fix(down)} stdDeviation={fix(blur)} floodColor="black" floodOpacity={fix(strength)} />
  </filter>
);
