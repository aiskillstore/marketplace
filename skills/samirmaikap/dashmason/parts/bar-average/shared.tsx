'use client';

import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react';
import { readEntries } from './data';
import type { BarAverageProps, Entry } from './data';
import { fix, shorten, widthOf } from './drawing';
import './shared.css';

export type { BarAverageLabels, BarAveragePoint, BarAverageProps, BarAverageSeries } from './data';

/** Until the width is known, and on the server, the smallest one a chart is made for. */
const smallest = 340;

/** A text with all that a drawing writes. Its width says how much wider your font is than Figtree. */
const sample = 'Sat 19 $1,234,567.89 +$3,300 −$1,836 Average of 7 days';

/** Everything the pieces below need: the entries, their words, the room there is and the one that is chosen. `usual` is how many are drawn if nobody says. */
export function useBarAverage(props: BarAverageProps, usual: number) {
  const id = useId();
  const [card, setCard] = useState<HTMLElement | null>(null);
  const [{ width, stretch }, setRoom] = useState({ width: smallest, stretch: 1 });
  const [picked, pick] = useState<number | null>(null);

  useEffect(() => {
    if (!card) return;
    const measure = () => {
      const text = card.querySelector<SVGTextElement>('.bar-average-sample text');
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

  const data = useMemo(() => readEntries(props, usual), [props, usual]);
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
    hasMoved: picked !== null,
    pick,
  };
}

export type BarAverage = ReturnType<typeof useBarAverage>;

/** How wide the longest of some words is. Sizes follow the longest one, so that no press changes a size. */
export const widest = ({ entries, wide }: Pick<BarAverage, 'entries' | 'wide'>, size: number, wordOf: (entry: Entry) => string) =>
  Math.max(0, ...entries.map((entry) => wide(wordOf(entry), size)));

/** The day and its distance from the average: in one line, or in two for all days if one of them has no room. `below` is the room of the second line. */
export function linesOf(chart: BarAverage, size: number, room: number, below = room) {
  const isOne = widest(chart, size, ({ date, gap }) => `${date}, ${gap}`) <= room;
  const entry = chart.entries[chart.chosen];
  if (!entry) return { count: 1, lines: [] };
  if (isOne) return { count: 1, lines: [entry.gap ? `${entry.date}, ${entry.gap}` : entry.date] };
  return { count: 2, lines: [dayLine(chart, size, room), shorten(entry.gap || '\u00a0', below, (text) => chart.wide(text, size))] };
}

/** The chosen day: 'Sat, Dec 19, today', or without 'today' where that has no room. */
export function dayLine({ entries, chosen, wide }: BarAverage, size: number, room: number) {
  const { when = '', date = '' } = entries[chosen] ?? {};
  return wide(when, size) <= room ? when : shorten(date, room, (text) => wide(text, size));
}

/** The entry that an arrow key, Home or End leads to. After the last one comes the first. Up and down go one row, if there are rows. */
export function entryAfter(key: string, i: number, count: number, perRow = 0) {
  const next = (i + 1) % count;
  const back = (i + count - 1) % count;
  const jump = (way: number) => (i + way < 0 || i + way >= count ? i : i + way);
  return { ArrowRight: next, ArrowLeft: back, ArrowDown: perRow ? jump(perRow) : next, ArrowUp: perRow ? jump(-perRow) : back, Home: 0, End: count - 1 }[key];
}

/** All a design needs to draw. */
export type Scene = Pick<BarAverage, 'id' | 'entries' | 'top' | 'perRow' | 'chosen' | 'width' | 'wide'> & {
  /** What stays free at the sides of the card. */
  pad: number;
  /** The height the customer asked for. */
  height?: number;
  /** The names, cut short where they are very long. Dates are never cut. */
  nameOf: (entry: Entry, room: number) => string;
};

export type Drawing = {
  /** From the words above down to the lower edge of the card. */
  height: number;
  shapes: ReactNode;
  words: ReactNode;
  /** The button of each entry. */
  spots: { left: number; top: number; width: number; height: number }[];
  /** Pegs: the average stands on the block, at this place. In the others it stands at the right above the drawing. */
  onBlock?: { left: number; top: number; size: number; isBrief: boolean };
  /** Days that stand above each other, for the keys up and down. */
  perRow?: number;
};

export const nameSize = 13;
/** The large figure where nothing is in its way. */
export const figureSize = 34;

type CardProps = {
  chart: BarAverage;
  design: string;
  /** Does the average stand on the block instead of above the drawing, and does the drawing write how far each day is from it? */
  plan: (scene: Scene) => { hasBlock: boolean; hasGaps: boolean };
  draw: (scene: Scene) => Drawing;
};

/** The card of the three drawings: the words, the drawing, and one button for each entry. */
export function Card({ chart, design, plan, draw }: CardProps) {
  const { entries, hasDates, chosen, pick, home, width, wide, id, top, perRow, props, empty } = chart;
  const pad = width < 400 ? 20 : 28;
  const room = width - 2 * pad;
  const nameOf = ({ name }: Entry, most: number) => (hasDates ? name : shorten(name, most, (text) => wide(text, nameSize)));
  const scene: Scene = { id, entries, top, perRow, chosen, width, wide, pad, height: props.height, nameOf };

  const { hasBlock, hasGaps } = entries.length ? plan(scene) : { hasBlock: false, hasGaps: true };
  const isBrief = widest(chart, 20, ({ mean }) => mean.round) > room * 0.36;
  const meanOf = ({ mean }: Entry) => (isBrief ? mean.brief : mean.round);
  const side = hasBlock || !entries.length ? 0 : Math.max(widest(chart, nameSize, ({ averageLine }) => averageLine), widest(chart, 20, meanOf)) + 16;
  const trendWidth = hasBlock ? 0 : widest(chart, nameSize, ({ trend }) => trend) + 16;
  const size = Math.min(figureSize, (room - side) / Math.max(1, widest(chart, 1, ({ amount }) => amount.exact) - 0.02 * Math.min(...entries.map(({ amount }) => amount.exact.length))));
  // The first line shares its height with the trend at the right, the second one has the whole width
  const text = linesOf(chart, nameSize, room - trendWidth, room);
  const lines = hasGaps ? [dayLine(chart, nameSize, room - trendWidth)] : text.lines;
  const headHeight = hasGaps || text.count === 1 ? 102 : 120;

  const entry = entries[chosen];
  const drawing = entry && draw(scene);
  const block = drawing?.onBlock;

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const to = event.key === 'Escape' ? home : entryAfter(event.key, chosen, entries.length, drawing?.perRow);
    if (to === undefined) return;
    event.preventDefault();
    pick(to);
    event.currentTarget.querySelectorAll('button')[to]!.focus();
  };

  return (
    <section ref={chart.setCard} className={`bar-average bar-average-card bar-average-${design}`} data-moved={chart.hasMoved || undefined} aria-label={props.title}>
      <div className="bar-average-head" style={{ height: headHeight, paddingInline: pad }}>
        <h3 className="bar-average-title" style={{ maxWidth: fix(room - side) }}>
          {props.title}
        </h3>
        <p className="bar-average-figure" style={{ fontSize: fix(size) }}>
          {entry?.amount.exact ?? empty}
        </p>
        {lines.map((line, i) => (
          <p key={i} className="bar-average-line">
            {line}
          </p>
        ))}
      </div>
      {entry && (
        <div className={`bar-average-usual${block ? ' is-on-block' : ''}`} style={block ? { left: fix(block.left), right: fix(block.left), top: fix(headHeight + block.top) } : { right: pad }}>
          <p>{entry.averageLine}</p>
          <p className="bar-average-mean" style={block && { fontSize: fix(block.size) }}>
            {block ? entry.mean[block.isBrief ? 'brief' : 'round'] : meanOf(entry)}
          </p>
          <p className="bar-average-trend">{entry.trend}</p>
        </div>
      )}
      {drawing ? (
        <div className="bar-average-plot" role="group" dir="ltr" aria-label={props.title} style={{ height: fix(drawing.height) }} onKeyDown={onKeyDown}>
          <svg aria-hidden="true">{drawing.shapes}</svg>
          <svg aria-hidden="true">{drawing.words}</svg>
          {entries.map(({ spoken }, i) => {
            const { left, top, width, height } = drawing.spots[i]!;
            const style = { left: fix(left), top: fix(top), width: fix(width), height: fix(height) };
            return <button key={i} type="button" style={style} aria-label={spoken} aria-pressed={i === chosen} tabIndex={i === chosen ? 0 : -1} onClick={() => pick(i)} />;
          })}
        </div>
      ) : (
        <div className="bar-average-plot" style={{ height: props.height ?? 200 }} role="note" aria-label={empty} />
      )}
      <Sample />
    </section>
  );
}

/** Out of sight, to measure your font. */
export const Sample = () => (
  <svg className="bar-average-sample" aria-hidden="true">
    <text>{sample}</text>
  </svg>
);

/** For the group of all that belongs to one day: which one it is, and if it is chosen. */
export const dayOf = (i: number, chosen: number) => ({ 'data-day': i, className: i === chosen ? 'is-chosen' : undefined });

type WordProps = { x: number; y: number; className: string; align?: 'start' | 'middle' | 'end'; children: string };

/** A word in the drawing. `y` is the line it stands on. */
export const Word = ({ x, y, className, align = 'middle', children }: WordProps) => (
  <text x={fix(x)} y={fix(y)} textAnchor={align} className={className}>
    {children}
  </text>
);

/** The colours of a piece, as classes in shared.css: a good day in Pegs, a good day in Rack and Notch, a weak one, and the chosen one. */
export type Tone = 'pale' | 'good' | 'weak' | 'here';

/** Every piece is painted twice, at rest and chosen, and the second one fades in. */
export const Both = ({ tone, children }: { tone: Tone; children: (tone: Tone) => ReactNode }) => (
  <>
    <g className="bar-average-cool">{children(tone)}</g>
    <g className="bar-average-hot">{children('here')}</g>
  </>
);

type OvalProps = { x: number; y: number; radius: number; flat: number; className: string; blur?: string };

/** A circle that lies on the ground, seen from the front. `flat` is its height for a width of 1. */
export const Oval = ({ x, y, radius, flat, className, blur }: OvalProps) => (
  <ellipse className={className} cx={fix(x)} cy={fix(y)} rx={fix(radius)} ry={fix(radius * flat)} filter={blur && `url(#${blur})`} />
);

/** A round piece that stands at `from` and ends at `to`, with a bright rim on its top. */
export const Post = ({ x, from, to, radius, flat, id, tone }: { x: number; from: number; to: number; radius: number; flat: number; id: string; tone: Tone }) => (
  <g className={`is-${tone}`}>
    <path className="bar-average-piece" d={`M${fix(x - radius)} ${fix(to)}V${fix(from)}A${fix(radius)} ${fix(radius * flat)} 0 0 0 ${fix(x + radius)} ${fix(from)}V${fix(to)}Z`} fill={`url(#${id}-${tone})`} />
    <Oval className="bar-average-rim" x={x} y={to} radius={radius} flat={flat} />
    <Oval className="bar-average-top" x={x} y={to + 0.6} radius={Math.max(radius - 2, radius * 0.7)} flat={flat} />
  </g>
);

/** Light that falls on a round piece from the upper left. `isLying`: the piece lies on its side. */
export const RoundLight = ({ id, tone, isLying }: { id: string; tone: Tone; isLying?: boolean }) => (
  <linearGradient id={`${id}-${tone}`} className={`is-${tone}`} x1="0" y1="0" x2={isLying ? 0 : 1} y2={isLying ? 1 : 0}>
    <stop offset="0" stopColor="var(--near)" />
    <stop offset="0.3" stopColor="var(--light)" />
    <stop offset="0.62" stopColor="var(--own)" />
    <stop offset="1" stopColor="var(--far)" />
  </linearGradient>
);

/** Colours from left to right, or down if `isDown`. Each stop is a place and a colour. */
export const Light = ({ id, stops, isDown, isLeaning }: { id: string; stops: [offset: number, colour: string][]; isDown?: boolean; isLeaning?: boolean }) => (
  <linearGradient id={id} x1="0" y1="0" x2={isLeaning ? 0.7 : isDown ? 0 : 1} y2={isLeaning || isDown ? 1 : 0}>
    {stops.map(([offset, colour]) => (
      <stop key={offset} offset={offset} stopColor={colour} />
    ))}
  </linearGradient>
);

/** The light on the front edge of a plate, gone where the edge turns away. */
export const EdgeLight = ({ id }: { id: string }) => (
  <Light id={id} stops={[[0, 'transparent'], [0.07, 'var(--edge-light)'], [0.93, 'var(--edge-light)'], [1, 'transparent']]} />
);

/** A soft edge as an SVG filter, because Safari leaves out what CSS does to a part of a drawing. */
export const Blur = ({ id, size }: { id: string; size: number }) => (
  <filter id={id} x="-60%" y="-60%" width="220%" height="220%">
    <feGaussianBlur stdDeviation={size} />
  </filter>
);

/** Values of its own for a piece of CSS. */
export const vars = (values: Record<`--${string}`, string | number | undefined>) => values as CSSProperties;
