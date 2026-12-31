'use client';

import { useMemo, useState } from 'react';
import type { FocusEvent, KeyboardEvent, MouseEvent, ReactNode } from 'react';
import { readNetwork } from './data';
import type { Network, NetworkProps, Part } from './data';
import './shared.css';

export type { NetworkLabels, NetworkLink, NetworkPart, NetworkProps } from './data';

/** What all designs share: the numbers, which part is pressed, and the keys. */
export function useNetwork(props: NetworkProps) {
  const { selected, defaultSelected = null, onSelect } = props;
  const network = useMemo(() => readNetwork(props), [props]);
  const [own, setOwn] = useState(defaultSelected);
  /** The place of the one part that Tab goes to. */
  const [stop, setStop] = useState(0);
  const id = selected === undefined ? own : selected;
  const kept = network.parts.find((part) => part.id === id);

  const keep = (part?: Part) => {
    const next = part?.id ?? null;
    setOwn(next);
    onSelect?.(next);
  };
  /** The part an event belongs to: its button, or its body in the drawing. */
  const partAt = (target: EventTarget) => network.parts[Number((target as Element).closest('[data-part]')?.getAttribute('data-part') ?? -1)];
  const events = {
    onClick({ target, currentTarget }: MouseEvent<HTMLElement>) {
      const part = partAt(target);
      if (!part) return;
      // After a press on a body the keys go on from its button, without a ring around it
      const button = currentTarget.querySelector<HTMLElement>(`button[data-part="${part.index}"]`);
      if (!button?.contains(target as Element)) button?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
      keep(part === kept ? undefined : part);
    },
    onFocus({ target }: FocusEvent) {
      setStop(partAt(target)?.index ?? 0);
    },
    onKeyDown(event: KeyboardEvent<HTMLElement>) {
      if (event.key === 'Escape' && kept) keep();
      else walk(event);
    },
  };
  /** What every button of a part has. */
  const buttonOf = (part: Part) =>
    ({ type: 'button', 'data-part': part.index, 'aria-pressed': part === kept, 'aria-label': part.spoken, tabIndex: part.index === Math.min(stop, network.parts.length - 1) ? 0 : -1 }) as const;
  return { network, kept, events, buttonOf };
}

/** The arrow keys, Home and End go from part to part, in the order in which you gave them. */
function walk(event: KeyboardEvent<HTMLElement>) {
  const place = (button: Element) => Number(button.getAttribute('data-part'));
  const buttons = [...event.currentTarget.querySelectorAll('button')].sort((a, b) => place(a) - place(b));
  const at = buttons.findIndex((button) => button === event.target);
  const next = { ArrowRight: at + 1, ArrowDown: at + 1, ArrowLeft: at - 1, ArrowUp: at - 1, Home: 0, End: -1 }[event.key];
  if (at < 0 || next === undefined) return;
  event.preventDefault();
  buttons.at(next % buttons.length)?.focus();
}

/** The pressed part comes forward, and what has nothing to do with it turns pale. */
export const pressOf = (part: Part, kept?: Part) => (part === kept ? ' is-on' : kept && !kept.route.has(part.index) ? ' is-off' : '');

/** What is said of a part while it is pressed. */
export const Facts = ({ part }: { part: Part }) => (
  <>
    <h3 className="network-headline">
      {part.label} {part.long}
    </h3>
    <dl className="network-facts">
      {part.facts.map(({ name, text }) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{text}</dd>
        </div>
      ))}
    </dl>
  </>
);

/** What is said of the whole. */
export const Overview = ({ network: { headline, note } }: { network: Network }) => (
  <>
    <h3 className="network-headline">{headline}</h3>
    {note && <p className="network-note">{note}</p>}
  </>
);

export function Card({ net, className, children }: { net: ReturnType<typeof useNetwork>; className: string; children: ReactNode }) {
  const { title, headline, locale } = net.network;
  return (
    <section className={`network ${className}`} lang={locale} aria-label={`${title}. ${headline}`} {...net.events}>
      <div className="network-card">{children}</div>
    </section>
  );
}
