import type { ReactNode } from 'react';

/** What the numbers say: from the lines of a bill to steps, sums and words. No React in here. */

export type BuildLine = {
  /** The name of the line. Every line needs a different one. */
  label: string;
  /** What the line adds. Below zero it takes something off. */
  value: number;
  /** Any icon that takes its colour from `currentColor`. Only Soft, Sheet and Two-tone show it. */
  icon?: ReactNode;
};

export const defaultLabels = {
  /** Over the figure. */
  total: 'Total',
  /** Over the figure when a line is pressed. The first line has only its own name. */
  after: 'After {label}',
  /** What a screen reader says for a line: its name, its amount and the sum up to there. */
  spoken: '{label}, {amount}, then {sum}',
};

export type BuildLabels = typeof defaultLabels;

export type BuildProps = {
  /** What is added up, such as "Order #4827". */
  title: string;
  /** The first line is where the sum begins, the others change it. */
  lines: BuildLine[];
  /** How an amount is written. */
  format?: 'money' | 'number';
  /** Three letters, such as 'EUR'. Only for 'money'. */
  currency?: string;
  locale?: string;
  /** The label of the line that is pressed, or null. Left out: the card keeps it by itself. */
  selected?: string | null;
  defaultSelected?: string | null;
  /** A line was pressed. null: back to the total. */
  onSelect?: (label: string | null) => void;
  labels?: Partial<BuildLabels>;
};

export type Amount = {
  long: string;
  /** "$18.4K", for where the long one has no room. */
  brief: string;
};

export type Step = {
  label: string;
  /** Its place among the steps. */
  index: number;
  icon?: ReactNode;
  value: number;
  /** Where the sum was before this line, and where it is after it. */
  from: number;
  sum: number;
  side: 'first' | 'less' | 'more';
  /** Its place among the steps of its side. */
  nth: number;
  amount: Amount;
  sumAmount: Amount;
  /** What stands over the figure when this line is pressed. */
  name: string;
  spoken: string;
};

const fill = (label: string, words: Record<string, string>) => label.replace(/\{(\w+)\}/g, (whole, key: string) => words[key] ?? whole);

/** 0.1 + 0.2 is 0.3 here, and nothing is ever "minus zero". */
const exact = (value: number) => Number(value.toFixed(6)) + 0;

/** The steps and the total. `sorted`: after the first line all that comes off, and then all that comes on top. */
export function readBill({ title, lines, format = 'number', currency = 'USD', locale = 'en-US', ...props }: BuildProps, sorted = false) {
  const labels = { ...defaultLabels, ...props.labels };
  const kind = format === 'money' ? ({ style: 'currency', currency } as const) : {};
  const long = new Intl.NumberFormat(locale, format === 'money' ? kind : { maximumFractionDigits: 2 });
  const brief = new Intl.NumberFormat(locale, { ...kind, notation: 'compact', minimumFractionDigits: 0, maximumFractionDigits: 1 });
  /** With a real minus, which is as wide as a digit. */
  const join = (pieces: Intl.NumberFormatPart[]) => pieces.map(({ type, value }) => (type === 'minusSign' && value === '-' ? '−' : value)).join('');
  const write = (value: number): Amount => ({ long: join(long.formatToParts(value)), brief: join(brief.formatToParts(value)) });

  const [first, ...others] = lines;
  const ordered = !first ? [] : [first, ...(sorted ? [...others.filter(({ value }) => value < 0), ...others.filter(({ value }) => value >= 0)] : others)];
  let sum = 0;
  const nth = { first: 0, less: 0, more: 0 };
  const steps = ordered.map(({ label, value, icon }, index): Step => {
    const from = sum;
    sum = exact(sum + value);
    const side = !index ? 'first' : value < 0 ? 'less' : 'more';
    const [amount, sumAmount] = [write(value), write(sum)];
    return {
      label, index, icon, value, from, sum, side, nth: nth[side]++, amount, sumAmount,
      name: index ? fill(labels.after, { label }) : label,
      spoken: index ? fill(labels.spoken, { label, amount: amount.long, sum: sumAmount.long }) : `${label}, ${amount.long}`,
    };
  });
  return { title, steps, sum, total: write(sum), totalName: labels.total, isEmpty: !steps.some(({ value }) => value) };
}

export type Bill = ReturnType<typeof readBill>;
