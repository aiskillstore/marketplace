import type { ReactNode } from 'react';

/** One part of a total, such as a sales channel or a price plan. */
export type StatLayer = {
  label: string;
  /** One amount for every entry in `dates`. */
  history: number[];
};

export type StatItem = {
  /** The name of the figure, such as "Revenue". */
  label: string;
  /** The figure. `null` when there is none yet. */
  value: number | null;
  /** How the figure is written. With `percent`, 2.1 means 2.1%. Default: `number`. */
  format?: 'number' | 'money' | 'percent';
  /** Digits after the point. Default: what the currency uses, 1 for percent, at most 2 for numbers. */
  digits?: number;
  /** The change in percent: 6.2 is written as "Up 6.2%", -2 as "Down 2.0%". */
  change?: number;
  /** Your own words in place of the ones made from `change` or `target`. */
  changeText?: string;
  /** Which way is good news. `down` for costs, returns and churn. Default: `up`. */
  goodWhen?: 'up' | 'down';
  /** The goal: at least this much, or at most this much when `goodWhen` is `down`. Drawn in place of `history`. */
  target?: number;
  /** The figures up to now, oldest first. `null` where one is missing. */
  history?: (number | null)[];
  /** The parts that add up to the figure. They replace `history`, and Corner draws each one. */
  layers?: StatLayer[];
  /** `bars` and `area` count from zero. `line` suits averages and rates. Default: `area` for `layers`, otherwise `bars`. */
  chart?: 'bars' | 'area' | 'line';
  /** Any icon that takes its colour from `currentColor`. */
  icon?: ReactNode;
  /** Makes the whole card a link. */
  href?: string;
  /** Words in place of the figure when `value` is `null`. */
  emptyText?: string;
  /** Words in place of the figure when it could not be loaded. */
  error?: string;
};

export const defaultLabels = {
  up: 'Up {change}',
  down: 'Down {change}',
  same: 'No change',
  atMost: 'Target at most {target}',
  atLeast: 'Target at least {target}',
  over: 'Over the {target} target',
  under: 'Under the {target} target',
  target: 'Target {target}',
  /** Fuse, about the first three figures. */
  product: '{second} × {third} = {product}',
  rounded: '{product}. {name} is rounded, so this differs from {total} by {difference}',
  empty: 'Nothing yet',
  /** Only heard by a screen reader, where the card shows it with a colour. */
  attention: 'Needs a look',
};

export type StatLabels = typeof defaultLabels;

export type StatProps = {
  items: StatItem[];
  /** The name of the whole row for a screen reader. Default: "Key figures". */
  label?: string;
  /** Default: `en-US`. Always the same on the server and in the browser. */
  locale?: string;
  /** Default: `USD`. */
  currency?: string;
  /** One ISO date for every entry in `history`, such as "2026-12-19". */
  dates?: string[];
  /** How a date is written in a chart. Default: the short weekday. */
  dateFormat?: Intl.DateTimeFormatOptions;
  /** Your words for the texts that the cards write themselves. */
  labels?: Partial<StatLabels>;
  /** Spines and Index: the figure that lies open, counted from 0. Leave it out and the row remembers it by itself. */
  selected?: number;
  /** Spines and Index: the figure that lies open at first. Default: 0. */
  defaultSelected?: number;
  /** Spines and Index: somebody opened another figure. */
  onSelect?: (index: number) => void;
};

export type Words = ReturnType<typeof createWords>;

/** Everything that turns numbers and dates into words. */
export function createWords({ label = 'Key figures', locale = 'en-US', currency = 'USD', dates = [], dateFormat = { weekday: 'short' }, labels }: StatProps) {
  const percent = new Intl.NumberFormat(locale, { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const calendar = new Intl.DateTimeFormat(locale, { ...dateFormat, timeZone: 'UTC' });
  const formatOf = ({ format = 'number', digits = format === 'percent' ? 1 : undefined }: StatItem) => {
    const fraction = digits === undefined ? {} : { minimumFractionDigits: digits, maximumFractionDigits: digits };
    if (format === 'money') return new Intl.NumberFormat(locale, { style: 'currency', currency, ...fraction });
    if (format === 'percent') return new Intl.NumberFormat(locale, { style: 'percent', ...fraction });
    return new Intl.NumberFormat(locale, { maximumFractionDigits: 2, ...fraction });
  };

  return {
    label,
    labels: { ...defaultLabels, ...labels },

    change: (value: number) => percent.format(Math.abs(value) / 100),

    value: (value: number, item: StatItem) => formatOf(item).format(item.format === 'percent' ? value / 100 : value),

    /** The smallest step in which a figure is written: 0.01 for dollars, 0.1 for a percentage. */
    step: (item: StatItem) => 10 ** -(formatOf(item).resolvedOptions().maximumFractionDigits ?? 0),

    /** The last date belongs to the last entry, so a short history still gets the right names. */
    date(index: number, count: number) {
      const date = dates[dates.length - count + index];
      // British English writes "Sept", all other months have three letters
      return date ? calendar.format(new Date(date)).replace(/\bSept\b(?!\.)/, 'Sep') : '';
    },
  };
}

export type Reading = {
  /** The large words: the figure, or what is said in its place. */
  figure: string;
  isNumber: boolean;
  /** The line under the figure, and the sign in front of it. */
  text: string;
  mark?: 'up' | 'down' | 'same' | 'ok' | 'alert';
  state: 'good' | 'attention' | 'empty' | 'error';
  chart?: 'bars' | 'area' | 'line' | 'target';
  history: (number | null)[];
};

/** What a card says and shows for one item. */
export function readItem(item: StatItem, words: Words): Reading {
  const { value, change, changeText, target, goodWhen = 'up', error, emptyText } = item;
  const { labels } = words;
  const history = historyOf(item);
  const shown = { chart: chartOf(item, history), history };

  if (error) return { figure: error, isNumber: false, text: changeText ?? '', mark: 'alert', state: 'error', history };
  if (value === null) return { figure: emptyText ?? labels.empty, isNumber: false, text: changeText ?? '', state: 'empty', ...shown };

  const say = (mark: Reading['mark'], state: Reading['state'], text = ''): Reading => ({
    figure: words.value(value, item),
    isNumber: true,
    text: changeText ?? text,
    mark,
    state,
    ...shown,
  });

  if (target !== undefined) {
    const goal = (label: string) => fill(label, { target: words.value(target, item) });
    const missed = goodWhen === 'up' ? value < target : value > target;
    if (missed) return say('alert', 'attention', goal(goodWhen === 'up' ? labels.under : labels.over));
    if (change === undefined) return say('ok', 'good', goal(goodWhen === 'up' ? labels.atLeast : labels.atMost));
  }

  if (change === undefined) return say(undefined, 'good');
  if (change === 0) return say('same', 'good', labels.same);
  const mark = change > 0 ? 'up' : 'down';
  return say(mark, mark === goodWhen ? 'good' : 'attention', fill(labels[mark], { change: words.change(change) }));
}

/** The entries that have a figure, each with its place in the row. */
export function knownEntries(history: Reading['history']) {
  return history.flatMap((value, index) => (value === null ? [] : [{ value, index }]));
}

/** A row without items still says something. */
export function itemsOrEmpty(items: StatItem[], { label }: Words): StatItem[] {
  return items.length ? items : [{ label, value: null }];
}

/** Three and six figures stand in threes, all others in fours. */
export const columnsOf = (count: number) => (count % 3 ? Math.min(count, 4) : 3);

/** The number of characters in the longest figure. All figures in a row take the size that this one needs. */
export function longestFigure(readings: Reading[]) {
  return Math.max(1, ...readings.map(({ isNumber, figure }) => (isNumber ? figure.length : 0)));
}

/** Two decimals are enough for a drawing, and they come out the same on every machine. */
export const round = (value: number) => Math.round(value * 100) / 100;

/** Puts the texts where the label has their names in braces. */
export function fill(label: string, texts: Record<string, string>) {
  return label.replace(/\{(\w+)\}/g, (braces, name: string) => texts[name] ?? braces);
}

function historyOf({ layers, history = [] }: StatItem): Reading['history'] {
  if (!layers?.length) return history;
  const count = Math.max(...layers.map((layer) => layer.history.length));
  return Array.from({ length: count }, (_, index) => layers.reduce((sum, layer) => sum + (layer.history[index] ?? 0), 0));
}

function chartOf({ target, layers, chart = layers ? 'area' : 'bars' }: StatItem, history: Reading['history']): Reading['chart'] {
  if (target !== undefined) return 'target';
  const known = knownEntries(history);
  if (known.length < 2) return known.length ? 'bars' : undefined;
  // Bars and areas are amounts above zero. A history that goes below zero is a line.
  return known.some(({ value }) => value < 0) ? 'line' : chart;
}
