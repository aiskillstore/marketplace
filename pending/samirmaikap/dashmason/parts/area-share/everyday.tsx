'use client';

import { useState } from 'react';
import type { CSSProperties, PointerEvent, ReactNode } from 'react';
import { fix, nameRow } from './drawing';
import { Card, Steady, Title, useAreaShare, walk } from './shared';
import type { AreaShare, AreaShareProps } from './shared';
import './everyday.css';

/** Soft, Sheet and Two-tone: one part is always in front, and you point at a moment. */
export function useEveryday(props: AreaShareProps) {
  const chart = useAreaShare(props, 260);
  const { last, moments, parts, pressed, largest } = chart;
  const [picked, pick] = useState<number | null>(null);
  /** The part in front. */
  const front = pressed < 0 ? largest : pressed;
  /** The moment somebody points at, otherwise the last one. */
  const at = picked === null ? last : Math.min(picked, last);
  return {
    ...chart,
    front,
    at,
    pick,
    percentOf: (part: number) => parts[part]?.percents[at] ?? chart.write(0),
    moment: moments[at]?.short ?? '',
    /** Where a moment stands, from 0 to 1. A single one stands in the middle. */
    place: last > 0 ? at / last : 0.5,
  };
}

export type Everyday = ReturnType<typeof useEveryday>;

/** The card with the moment as a number the CSS can use. */
export function EverydayCard({ chart, className, children }: { chart: Everyday; className: string; children: ReactNode }) {
  return (
    <Card chart={chart as AreaShare} className={`area-share-everyday ${className}`}>
      <div style={{ '--at': `${fix(chart.place * 100)}%` } as CSSProperties}>
        <header className="area-share-top">
          <Title chart={chart as AreaShare} />
          <Steady className="area-share-when" texts={chart.isEmpty ? [] : chart.moments.map(({ short }) => short)}>
            {chart.isEmpty ? chart.words.empty : chart.moment}
          </Steady>
        </header>
        {children}
      </div>
    </Card>
  );
}

/** The share of the part in front in large type, and one sentence about it. */
export function Figure({ chart }: { chart: Everyday }) {
  const { parts, front, at, moments, story, isEmpty } = chart;
  const part = parts[front];
  if (!part) return null;
  return (
    <div className="area-share-lead">
      <Steady className="area-share-figure" texts={part.percents}>
        {chart.percentOf(front)}
      </Steady>
      <Steady className="area-share-story" texts={isEmpty ? [] : moments.map((_, i) => story(front, i))}>
        {isEmpty ? part.name : story(front, at)}
      </Steady>
    </div>
  );
}

/** What makes an area answer to the pointer. `across` finds the element inside it that runs from the first to the last moment. */
export function pointing({ last, pick, isEmpty }: Everyday, across?: string) {
  if (isEmpty || last < 1) return {};
  const slider = (area: HTMLElement) => area.closest('.area-share')?.querySelector<HTMLInputElement>('input');
  return {
    onPointerMove: ({ currentTarget, clientX }: PointerEvent<HTMLElement>) => {
      const line = across ? currentTarget.querySelector(across) : currentTarget;
      const box = line?.getBoundingClientRect();
      if (box?.width) pick(Math.max(0, Math.min(last, Math.round(((clientX - box.left) / box.width) * last))));
    },
    onPointerLeave: ({ currentTarget }: PointerEvent<HTMLElement>) => {
      const input = slider(currentTarget);
      pick(input?.matches(':focus-visible') ? Number(input.value) : null);
    },
  };
}

/** The names of the moments under the drawing, and over it the slider that the keys and a screen reader use. */
export function Moments({ chart }: { chart: Everyday }) {
  const { moments, width, at, last, parts, words, pick, isEmpty } = chart;
  const row = nameRow(moments.map(({ short }) => short), width, 14, at);
  return (
    <>
      <div className="area-share-moments" dir="ltr" aria-hidden="true">
        {row.map(({ x, isShown }, i) =>
          isShown ? (
            <span key={i} className={i === at && !isEmpty ? 'is-chosen' : undefined} style={{ left: fix(x) }}>
              {moments[i]!.short}
            </span>
          ) : null,
        )}
      </div>
      {!isEmpty && last > 0 && (
        <input
          type="range"
          dir="ltr"
          min={0}
          max={last}
          step={1}
          value={at}
          aria-label={words.moment}
          aria-valuetext={`${moments[at]!.spoken}: ${parts.map(({ name, percents }) => `${name} ${percents[at]}`).join(', ')}`}
          onChange={(event) => pick(Number(event.target.value))}
          onBlur={() => pick(null)}
        />
      )}
    </>
  );
}

/** A drawing that is as wide as its box: 100 for each step from moment to moment, and 100 high. */
export function Stretched({ chart, children }: { chart: Everyday; children: ReactNode }) {
  return (
    <svg viewBox={`0 0 ${Math.max(1, chart.last) * 100} 100`} preserveAspectRatio="none" aria-hidden="true">
      {children}
    </svg>
  );
}

/** The parts as buttons. A press brings one to the front. */
export function Parts({ chart, children, ...area }: { chart: Everyday; children: (part: number) => ReactNode } & ReturnType<typeof pointing>) {
  const { parts, front, select, words } = chart;
  if (!parts.length) return null;
  return (
    <div className="area-share-parts" role="group" aria-label={words.parts} onKeyDown={walk} {...area}>
      {parts.map((_, i) => (
        <button key={i} type="button" data-part={i} className={`area-share-part${i === front ? ' is-front' : ''}`} aria-pressed={i === front} onClick={() => i !== chart.pressed && select(i)}>
          {children(i)}
        </button>
      ))}
    </div>
  );
}
