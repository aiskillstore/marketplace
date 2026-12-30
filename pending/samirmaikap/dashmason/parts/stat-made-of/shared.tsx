'use client';

import { useId, useMemo, useState } from 'react';
import type { KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { readParts } from './data';
import type { MadeOfProps, Part, Written } from './data';
import './shared.css';

export type { MadeOfItem, MadeOfLabels, MadeOfProps, Part } from './data';

/** What all designs share: the parts, and which one is pressed. */
export function useMadeOf(props: MadeOfProps, least = 0, sorted = false) {
  const { selected, defaultSelected = null, onSelect } = props;
  const id = useId();
  const reading = useMemo(() => readParts(props, { least, sorted }), [props, least, sorted]);
  const [own, setOwn] = useState(defaultSelected);
  const name = selected === undefined ? own : selected;
  const kept = reading.parts.find(({ label, holds }) => label === name || (name !== null && holds.includes(name)));

  const keep = (part?: Part) => {
    const next = part?.label ?? null;
    setOwn(next);
    onSelect?.(next);
  };
  /** The part an event belongs to, in the drawing or in a list. */
  const partAt = (target: EventTarget) => reading.parts[Number((target as Element).closest('[data-part]')?.getAttribute('data-part') ?? -1)];
  const events = {
    onClick({ target }: MouseEvent) {
      const part = partAt(target);
      if (part) keep(part === kept ? undefined : part);
    },
    onKeyDown(event: KeyboardEvent<HTMLElement>) {
      if (event.key === 'Escape' && kept) keep();
      else walk(event);
    },
  };
  return { ...reading, id, kept, partAt, events };
}

export type MadeOf = ReturnType<typeof useMadeOf>;

/** The arrow keys, Home and End go from button to button. */
function walk(event: KeyboardEvent<HTMLElement>) {
  const buttons = [...event.currentTarget.querySelectorAll('button')];
  const at = buttons.findIndex((button) => button === event.target);
  const next = { ArrowRight: at + 1, ArrowDown: at + 1, ArrowLeft: at - 1, ArrowUp: at - 1, Home: 0, End: -1 }[event.key];
  if (at < 0 || next === undefined) return;
  event.preventDefault();
  buttons.at(next % buttons.length)?.focus();
}

/** Each part has a colour of its own. */
export const colourOf = ({ index }: Part) => `is-${(index % 7) + 1}`;

export function Card({ made, className, children }: { made: MadeOf; className: string; children: ReactNode }) {
  return (
    <section className={`made ${className}`} aria-label={`${made.title}, ${made.total.long.text}`} {...made.events}>
      <div className="made-card">{children}</div>
    </section>
  );
}

/** What a button says to a screen reader. */
export const speak = ({ label, share, percent, amount, note }: Part) => [label, share > 0 && percent, amount.long.text, note].filter(Boolean).join(', ');

/** An amount with small cents. */
export const Money = ({ amount: { before, small, after } }: { amount: Written }) => (
  <b className="made-figure">
    {before}
    {small && <small>{small}</small>}
    {after}
  </b>
);
