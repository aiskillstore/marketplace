import type { ReactNode } from 'react';

/** What the numbers say: from a customer's items to parts and words. No React in here. */

export type MadeOfItem = {
  /** The name of the part. Every part needs a different one. */
  label: string;
  value: number;
  /** The change in percent: 6.2 is written as "Up 6.2%", -2 as "Down 2.0%". */
  change?: number;
  /** Any icon that takes its colour from `currentColor`. Only Soft, Sheet and Two-tone show it. */
  icon?: ReactNode;
};

export const defaultLabels = {
  up: 'Up {change}',
  down: 'Down {change}',
  same: 'No change',
  /** The small parts, put together. */
  more: '{count} more',
  /** Under their figure: how large the largest of them is. */
  each: 'Each {percent} or less',
  /** What stands for the whole in Soft, Sheet and Two-tone. */
  all: 'All parts',
  /** Nothing to draw yet. */
  empty: 'Nothing yet',
};

export type MadeOfLabels = typeof defaultLabels;

export type MadeOfProps = {
  /** What the figure is, such as "Revenue today". */
  title: string;
  items: MadeOfItem[];
  /** The change of the whole in percent. */
  change?: number;
  /** How an amount is written. */
  format?: 'money' | 'number';
  /** Three letters, such as 'EUR'. Only for 'money'. */
  currency?: string;
  locale?: string;
  /** The label of the part that is pressed, or null. Left out: the card keeps it by itself. */
  selected?: string | null;
  defaultSelected?: string | null;
  /** A part was pressed. null: back to the whole. */
  onSelect?: (label: string | null) => void;
  labels?: Partial<MadeOfLabels>;
};

/** An amount in three pieces, because the cents are written small: "$18,420", ".50" and "". */
export type Written = { text: string; before: string; small: string; after: string };
export type Amount = {
  long: Written;
  /** "$18.4K", for where the long one has no room. */
  brief: Written;
};

export type Trend = 'up' | 'down' | 'same';

export type Part = {
  label: string;
  /** Its place among the parts. */
  index: number;
  icon?: ReactNode;
  value: number;
  /** 0 to 1. */
  share: number;
  percent: string;
  amount: Amount;
  /** The line under the figure when this part is pressed. */
  note: string;
  /** Which way the change goes. */
  trend?: Trend;
  /** The names of the small parts that stand together in this one. */
  holds: string[];
};

/** More pieces than this cannot be told apart. */
const MOST = 7;

const fill = (label: string, words: Record<string, string>) => label.replace(/\{(\w+)\}/g, (whole, key: string) => words[key] ?? whole);

type Options = {
  /** Parts with a smaller share go together, when there are two or more of them. */
  least?: number;
  /** The largest part first. Otherwise the order of the items stays. */
  sorted?: boolean;
};

/** The parts, the whole and their words. A part at zero or below takes no room, but the total counts it. */
export function readParts({ title, items, change, format = 'number', currency = 'USD', locale = 'en-US', ...props }: MadeOfProps, { least = 0, sorted = false }: Options = {}) {
  const labels = { ...defaultLabels, ...props.labels };
  const isEmpty = !items.some(({ value }) => value);
  const kind = format === 'money' ? ({ style: 'currency', currency } as const) : {};
  const long = new Intl.NumberFormat(locale, format === 'money' ? kind : { maximumFractionDigits: 2 });
  const brief = new Intl.NumberFormat(locale, { ...kind, notation: 'compact', minimumFractionDigits: 0, maximumFractionDigits: 1 });
  const percent = new Intl.NumberFormat(locale, { style: 'percent' });
  const precise = new Intl.NumberFormat(locale, { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });

  const write = (value: number): Amount => {
    const text = long.format(value);
    const pieces = long.formatToParts(value);
    const point = pieces.findIndex(({ type }) => type === 'decimal');
    const join = (from: number, to?: number) => pieces.slice(from, to).map((piece) => piece.value).join('');
    const short = brief.format(value);
    return {
      long: point < 0 ? { text, before: text, small: '', after: '' } : { text, before: join(0, point), small: join(point, point + 2), after: join(point + 2) },
      brief: { text: short, before: short, small: '', after: '' },
    };
  };
  /** No part that is there says 0%, and none says 100% beside another. */
  const writeShare = (share: number) => {
    if (share > 0 && share < 0.005) return `<${percent.format(0.01)}`;
    if (share < 1 && share >= 0.995) return `>${percent.format(0.99)}`;
    return percent.format(share);
  };
  const trendOf = (value?: number): Trend | undefined => (value === undefined ? undefined : value > 0 ? 'up' : value < 0 ? 'down' : 'same');
  const noteOf = (value?: number) => ({ note: isEmpty ? labels.empty : writeChange(value), trend: isEmpty ? undefined : trendOf(value) });
  const writeChange = (value?: number) => {
    if (value === undefined) return '';
    if (!value) return labels.same;
    return fill(value > 0 ? labels.up : labels.down, { change: precise.format(Math.abs(value) / 100) });
  };

  const above = items.filter(({ value }) => value > 0).sort((a, b) => b.value - a.value);
  const whole = above.reduce((sum, { value }) => sum + value, 0);
  const large = above.filter(({ value }) => value / whole >= least).length;
  let count = above.length - large < 2 ? above.length : large;
  // The small ones together are a piece too
  if (count > MOST || (count < above.length && count === MOST)) count = MOST - 1;
  const small = new Set(above.slice(count));

  const read = ({ label, icon, value, change }: MadeOfItem): Omit<Part, 'index'> => {
    const share = whole ? Math.max(0, value) / whole : 0;
    return { label, icon, value, share, percent: writeShare(share), amount: write(value), ...noteOf(change), holds: [] };
  };
  const drawn = (sorted ? above : items).filter((item) => !small.has(item)).map(read);
  if (small.size) {
    const [largest] = small;
    const together = read({ label: fill(labels.more, { count: String(small.size) }), value: [...small].reduce((sum, { value }) => sum + value, 0) });
    drawn.push({ ...together, note: fill(labels.each, { percent: writeShare(largest!.value / whole) }), holds: [...small].map(({ label }) => label) });
  }
  // What has no piece stands behind the others
  if (sorted) drawn.sort((a, b) => b.value - a.value).push(...items.filter(({ value }) => value <= 0).map(read));

  return {
    title,
    parts: drawn.map((part, index): Part => ({ ...part, index })),
    total: write(items.reduce((sum, { value }) => sum + value, 0)),
    ...noteOf(change),
    isEmpty,
    all: labels.all,
  };
}

export type Reading = ReturnType<typeof readParts>;
