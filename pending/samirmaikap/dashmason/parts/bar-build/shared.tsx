'use client';

import { useMemo, useState } from 'react';
import type { KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { readBill } from './data';
import type { BuildProps, Step } from './data';
import './shared.css';

export type { BuildLabels, BuildLine, BuildProps, Step } from './data';

/** What all designs share: the steps, and which one is pressed. */
export function useBuild(props: BuildProps, sorted = false) {
  const { selected, defaultSelected = null, onSelect } = props;
  const bill = useMemo(() => readBill(props, sorted), [props, sorted]);
  const [own, setOwn] = useState(defaultSelected);
  const name = selected === undefined ? own : selected;
  const kept = bill.steps.find(({ label }) => label === name);

  const keep = (step?: Step) => {
    const next = step?.label ?? null;
    setOwn(next);
    onSelect?.(next);
  };
  /** The step an event belongs to, in the drawing or in a list. */
  const stepAt = (target: EventTarget) => bill.steps[Number((target as Element).closest('[data-step]')?.getAttribute('data-step') ?? -1)];
  const events = {
    onClick({ target }: MouseEvent) {
      const step = stepAt(target);
      if (step) keep(step === kept ? undefined : step);
    },
    onKeyDown(event: KeyboardEvent<HTMLElement>) {
      if (event.key === 'Escape' && kept) keep();
      else walk(event);
    },
  };
  return { ...bill, bill, kept, stepAt, events };
}

export type Build = ReturnType<typeof useBuild>;

/** The arrow keys, Home and End go from line to line, in the order of the bill. */
function walk(event: KeyboardEvent<HTMLElement>) {
  const place = (button: Element) => Number(button.getAttribute('data-step'));
  const buttons = [...event.currentTarget.querySelectorAll('button')].sort((a, b) => place(a) - place(b));
  const at = buttons.findIndex((button) => button === event.target);
  const next = { ArrowRight: at + 1, ArrowDown: at + 1, ArrowLeft: at - 1, ArrowUp: at - 1, Home: 0, End: -1 }[event.key];
  if (at < 0 || next === undefined) return;
  event.preventDefault();
  buttons.at(next % buttons.length)?.focus();
}

/** The first line is deep, what comes off is warm, what comes on top is pale and light in turn. */
export const colourOf = ({ side, nth }: Step, shades: number) => (side === 'first' ? 'is-first' : `is-${side}-${(nth % shades) + 1}`);

export function Card({ build, className, children }: { build: Build; className: string; children: ReactNode }) {
  return (
    <section className={`build ${className}`} aria-label={`${build.title}, ${build.totalName} ${build.total.long}`} {...build.events}>
      <div className="build-card">{children}</div>
    </section>
  );
}
