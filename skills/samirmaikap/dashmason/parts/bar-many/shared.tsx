'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react';
import { readDays } from './data';
import type { BarManyProps, Reading } from './data';
import './shared.css';

export type { BarManyLabels, BarManyProps, DayPoint } from './data';

/** Until the width is known, and on the server, the smallest one a chart is made for. */
const smallest = 340;

/** Everything the designs need: the days and weeks, their words, the room there is and the day somebody chose. */
export function useBarMany(props: BarManyProps) {
  const id = useId();
  const [plot, setPlot] = useState<HTMLElement | null>(null);
  const [width, setWidth] = useState(smallest);
  const [chosen, choose] = useState<number | null>(null);

  useEffect(() => {
    if (!plot) return;
    const observer = new ResizeObserver(() => {
      // In a closed tab nothing has a size. The last one stays, so the chart is right in the moment the tab opens
      if (plot.offsetWidth) setWidth(plot.offsetWidth);
    });
    observer.observe(plot);
    return () => observer.disconnect();
  }, [plot]);

  const data = useMemo(() => readDays(props), [props]);
  return {
    ...data,
    props,
    id,
    setPlot,
    width,
    /** Between the side of the card and the words. */
    side: width < 480 ? 20 : 28,
    /** The chosen day. */
    at: chosen !== null && chosen < data.days.length ? chosen : data.rest,
    choose,
  };
}

export type BarMany = ReturnType<typeof useBarMany>;

/** Numbers on their way from one place to the next: they start fast and arrive softly. Who asked for less motion sees them arrive at once. */
export function useGlide(target: number[], duration: number): number[] {
  const [place, setPlace] = useState(target);
  const current = useRef(target);
  const key = target.join();

  useEffect(() => {
    const to = key.split(',').map(Number);
    const from = current.current;
    const show = (next: number[]) => {
      current.current = next;
      setPlace(next);
    };
    if (from.join() === key) return;
    if (from.length !== to.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return show(to);
    const start = performance.now();
    let frame = requestAnimationFrame(function step(time) {
      const part = Math.max(0, Math.min(1, (time - start) / duration));
      const eased = 1 - (1 - part) ** 3;
      show(part === 1 ? to : from.map((value, i) => value + (to[i]! - value) * eased));
      if (part < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [key, duration]);

  return place.length === target.length ? place : target;
}

type Piece = { chart: BarMany };

/** The card with its title and its figure. `all` are the figures it can show: the longest one decides how large they are written. */
export function Card({ chart, name, reading, all, children }: Piece & { name: string; reading: Reading; all: string[]; children: ReactNode }) {
  const length = Math.max(1, ...all.map((amount) => amount.length));
  return (
    <section className={`bar-many bar-many-${name}`} aria-labelledby={chart.id}>
      <div className="bar-many-card">
        <header className="bar-many-head">
          <h3 id={chart.id}>{chart.props.title}</h3>
          {chart.days.length > 0 && (
            <>
              <p className="bar-many-figure" style={{ '--length': length } as CSSProperties}>
                {reading.amount}
              </p>
              <p className="bar-many-when">{reading.when}</p>
            </>
          )}
        </header>
        {children}
      </div>
    </section>
  );
}

export function Empty({ chart, height }: Piece & { height: number }) {
  return (
    <p className="bar-many-empty" style={{ height }}>
      {chart.labels.empty}
    </p>
  );
}

/** From the deepest to the lightest colour, the one that asks for a look, and the card itself. */
export type Tone = 't0' | 't1' | 't2' | 't3' | 't4' | 't5' | 't6' | 'look' | 'card';

/** A word on the drawing. `tone` is the colour it stands on, which decides whether it is light or dark. */
export type Word = { text: string; x: number; y: number; tone: Tone; size?: 13 | 14 | 16; bold?: boolean; align?: 'start' | 'end' };

/** Where a day or a week can be pressed. */
export type Place = { left: number; top: number; width: number; height: number };

type PlotProps = Piece & {
  height: number;
  /** The SVG shapes. */
  children: ReactNode;
  words: Word[];
  places: Place[];
  /** What a screen reader hears for each place. */
  spoken: string[];
  /** The chosen place. */
  at: number;
  onChoose: (i: number) => void;
};

/** The drawing with its words, and over it one button for each day or week. All buttons together take one press of Tab. */
export function Plot({ chart, height, children, words, places, spoken, at, onChoose }: PlotProps) {
  const last = places.length - 1;
  const walk = (event: KeyboardEvent<HTMLElement>, i: number) => {
    const to = { ArrowRight: i + 1, ArrowUp: i + 1, ArrowLeft: i - 1, ArrowDown: i - 1, Home: 0, End: last }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const next = Math.max(0, Math.min(last, to));
    onChoose(next);
    event.currentTarget.parentElement!.querySelectorAll('button')[next]!.focus({ preventScroll: true });
  };
  return (
    <div ref={chart.setPlot} className="bar-many-plot" style={{ height }} role="group" dir="ltr" aria-label={`${chart.props.title}, ${chart.total.when}`}>
      <svg className="bar-many-drawing" aria-hidden="true">
        {children}
      </svg>
      <div aria-hidden="true">
        {words.map(({ text, x, y, tone, size = 14, bold, align = 'middle' }, i) => (
          <span key={i} className={`bar-many-word is-${align} is-${tone}`} style={{ left: x, top: y, fontSize: size, fontWeight: bold ? 700 : 600 }}>
            {text}
          </span>
        ))}
      </div>
      {places.map((place, i) => (
        <button
          key={i}
          type="button"
          className="bar-many-button"
          style={place}
          aria-label={spoken[i]}
          aria-pressed={i === at}
          tabIndex={i === at ? 0 : -1}
          onClick={() => onChoose(i)}
          onKeyDown={(event) => walk(event, i)}
        />
      ))}
    </div>
  );
}
