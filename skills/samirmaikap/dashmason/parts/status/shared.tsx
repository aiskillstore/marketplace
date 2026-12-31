import { useState } from 'react';
import type { ReactNode } from 'react';
import './shared.css';

/** What a state means. The word says it, the colour and the sign repeat it. `open` waits for you, `now` is under way, `done` is finished, `bad` went wrong. */
export type Tone = 'open' | 'now' | 'done' | 'bad';

export type State = {
  name: string;
  tone: Tone;
  /** A sign of your own that takes its colour from `currentColor`. Without one the state gets the sign of its tone, where the design shows one. */
  icon?: ReactNode;
  /** It stands still at the step that comes before it in the list. */
  stopped?: boolean;
  /** It came back, and the way ends there. */
  back?: boolean;
};

/** All states of one kind. The order of the list is the way an item goes. */
export type Kind = { title: string; states: State[] };

export type StatusItem = {
  /** Different in every item, such as "#4829". */
  id: string;
  name: string;
  amount?: number;
  /** The name of a state. */
  payment: string;
  /** The name of a state. */
  progress: string;
};

export type StatusProps = {
  /** The heading. With `selected` some designs show the item there, then the title is only read out. */
  title: string;
  /** Words beside the heading, such as "6 of 142". */
  note?: string;
  items: StatusItem[];
  payment: Kind;
  progress: Kind;
  /** The id of the item that has a line of its own, with its states and the button. */
  selected?: string;
  /** The words on the button. Without them there is no button. */
  action?: string;
  onAction?: (item: StatusItem) => void;
  locale?: string;
  currency?: string;
  labels?: Partial<Labels>;
};

/** The two states of one item without the list, for a page about this item. */
export type StatusLabelsProps = Pick<StatusProps, 'payment' | 'progress'> & { item: Pick<StatusItem, 'payment' | 'progress'> };

/** Every word that a design adds to yours. */
const LABELS = {
  id: 'Order',
  name: 'Customer',
  amount: 'Total',
  empty: 'Nothing here yet',
  heading: (id: string) => `Order ${id}`,
  sentence: (id: string, state: string) => `Order ${id} is ${state.toLowerCase()}`,
};
export type Labels = typeof LABELS;

/** A state and its place on the way, counted from 0. */
export type Found = State & { at: number };
export type Row = { item: StatusItem; payment: Found; progress: Found };

const isStep = ({ stopped, back }: State) => !stopped && !back;
export const stepsOf = ({ states }: Kind) => states.filter(isStep);
export const isFinished = ({ tone }: State) => tone === 'done';
/** A step on the way needs no sign, its word says it. What is finished, stands still, came back or went wrong has one. */
export const hasSign = ({ tone, icon, stopped, back }: State) => Boolean(icon || stopped || back) || tone === 'done' || tone === 'bad';

/** An unknown name waits at the start, so that it is seen. */
export function findState({ states }: Kind, name: string): Found {
  const index = states.findIndex((state) => state.name === name);
  const state = states[index] ?? { name, tone: 'open' };
  return { ...state, at: Math.max(0, states.slice(0, index + 1).filter(isStep).length - 1) };
}

export function readStatus({ items, payment, progress, selected, locale = 'en-US', currency = 'USD', labels }: StatusProps) {
  const money = new Intl.NumberFormat(locale, { style: 'currency', currency });
  const rows = items.map((item) => ({ item, payment: findState(payment, item.payment), progress: findState(progress, item.progress) }));
  return {
    rows,
    chosen: rows.find(({ item }) => item.id === selected),
    labels: { ...LABELS, ...labels },
    print: (amount?: number) => (amount === undefined ? '–' : money.format(amount)),
  };
}

/** A sign of 24 by 24 from its path. */
export const icon = (path: string) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d={path} />
  </svg>
);

const SIGNS = {
  open: 'M12 4a8 8 0 1 0 .01 0M12 7.8v4.6l3 1.9',
  now: 'M5 12h14M13 6l6 6-6 6',
  done: 'M5 12.6l4.6 4.6L19 7.4',
  bad: 'M6.8 6.8l10.4 10.4M17.2 6.8L6.8 17.2',
  stopped: 'M9 6.5v11M15 6.5v11',
  back: 'M8.5 5L4 9.5 8.5 14M4 9.5h11a4.7 4.7 0 0 1 0 9.5h-4',
};

export function Sign({ state }: { state: State }) {
  const sign = state.back ? 'back' : state.stopped ? 'stopped' : state.tone;
  return (
    <span className="status-sign" aria-hidden="true">
      {state.icon ?? icon(SIGNS[sign])}
    </span>
  );
}

/** Reads the new state of the selected item out when it changes. At first it is silent. */
export function News({ of: { item, progress }, title, labels }: { of: Row; title: string; labels: Labels }) {
  const text = `${labels.heading(item.id)}, ${title}: ${progress.name}`;
  const [said, setSaid] = useState({ text, news: '' });
  if (said.text !== text) setSaid({ text, news: text });
  return (
    <p className="status-hidden" role="status">
      {said.news}
    </p>
  );
}
